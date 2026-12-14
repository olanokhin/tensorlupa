// Вход на страницу статистики через Cloudflare Access (та же схема, что /admin на reellexicon.com).
//
// Access стоит перед tensorlupa.com/api/admin/* и пускает только разрешённые адреса почты. Пройдя его, браузер
// присылает подписанный токен в заголовке Cf-Access-Jwt-Assertion. Подпись, срок, издателя и адресата токена
// воркер проверяет сам: если Access когда-нибудь окажется выключен или страницу откроют через workers.dev в обход
// него, без верного токена она всё равно не откроется. Пароля нет, подбирать нечего.

const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const parse = (s) => JSON.parse(new TextDecoder().decode(b64url(s)));

let certs = null;   // ключи команды Access, на час
async function keys(team) {
  if (certs && Date.now() - certs.at < 3600000) return certs.keys;
  const r = await fetch(`https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error(`access certs ${r.status}`);
  certs = { keys: (await r.json()).keys, at: Date.now() };
  return certs.keys;
}

// Адрес почты вошедшего или null, если токена нет или он не прошёл проверку.
export async function accessEmail(request, env) {
  const token = request.headers.get('cf-access-jwt-assertion');
  const team = env.ACCESS_TEAM, aud = env.ACCESS_AUD;
  if (!token || !team || !aud) return null;
  try {
    const [h, p, s] = token.split('.');
    const header = parse(h), payload = parse(p);
    const jwk = (await keys(team)).find((k) => k.kid === header.kid);
    if (!jwk || header.alg !== 'RS256') return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
    const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!ok || !auds.includes(aud)) return null;
    if (payload.iss !== `https://${team}.cloudflareaccess.com`) return null;
    if (typeof payload.exp !== 'number' || payload.exp * 1000 < Date.now()) return null;
    return typeof payload.email === 'string' ? payload.email : null;
  } catch {
    return null;
  }
}
