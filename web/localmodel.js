// Своя модель с компьютера: файл из блокнота Colab. micro-qwen3: .bin (micro-qwen3-8bit.bin или micro-qwen3-4bit.bin),
// micro-qwen4-UMoLT: .mq4w (micro-qwen4-umolt-8bit.mq4w для студии или micro-qwen4-umolt-4bit.mq4w для платы).
// Байты лежат в IndexedDB этого браузера, имя, устройство и разрядность — в localStorage ('mq.local'), чтобы студия знала о модели
// до загрузки (seed по умолчанию, меню). Выбрана ли она сейчас — 'mq.model' = 'local'. На сервер файл не уходит.

const DB = 'mq', STORE = 'files', KEY = 'local-model';

function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode), req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req.result);
    t.onerror = () => rej(t.error);
  });
}

// заголовок формата MQW3 (training/colab, export_bin): "MQW3", u32 версия, 8 × u32 формы, f32 rope_theta, f32 eps.
// Студия читает версии 1 (8 бит, scale на строку) и 3 (W4R)
function readMQW3(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, 48);
  const u = (i) => v.getUint32(4 + 4 * i, true);
  const version = u(0);
  if (version !== 1 && version !== 3) throw new Error('version');
  const h = { arch: 'qwen3', bits: version === 1 ? 8 : 4, vocab: u(1), hidden: u(2), inter: u(3), layers: u(4), heads: u(5), kvHeads: u(6), headDim: u(7) };
  const attn = h.hidden * h.heads * h.headDim * 2 + h.hidden * h.kvHeads * h.headDim * 2 + 2 * h.headDim;
  h.params = h.vocab * h.hidden + h.layers * (attn + 3 * h.hidden * h.inter + 2 * h.hidden) + h.hidden;
  return h;
}
// Образ micro-qwen4 (engine/mq4_image.c): "MQ4W", i32 версия (5: матрицы 8 бит, для студии; 4: W4R, как на плате),
// i32 длина, i32 смещение extras, затем устройство: 37 × i32, 2 × f32, 32 × i32 (типы слоёв), байты 16..300.
// Число параметров движок не сообщает: если устройство то же, что у опубликованной модели (Q4_SHAPE, FNV-1a этих
// байтов), оно то же; иначе не показываем
const Q4_SHAPE = 'ffc9fd79', Q4_PARAMS = 15220082;
function readMQ4W(bytes) {
  if (bytes.length < 300) throw new Error('not-model');
  const v = new DataView(bytes.buffer, bytes.byteOffset, 300);
  const version = v.getInt32(4, true);
  if (version !== 4 && version !== 5) throw new Error('version');
  // без n-грамм (ng_n, int 19, = 0) их поля 28..33 ничего не значат, а экспортёры пишут туда разное: не считаем
  const ng = v.getInt32(16 + 19 * 4, true) !== 0;
  let k = 0x811c9dc5;
  for (let i = 16; i < 300; i++) k = Math.imul(k ^ (ng || i < 128 || i >= 152 ? bytes[i] : 0), 0x01000193);
  const same = (k >>> 0).toString(16) === Q4_SHAPE;
  return { arch: 'qwen4', bits: version === 5 ? 8 : 4, params: same ? Q4_PARAMS : 0, same };
}
export function readHeader(bytes) {
  const magic = bytes.length >= 48 ? String.fromCharCode(...bytes.subarray(0, 4)) : '';
  if (magic === 'MQW3') return readMQW3(bytes);
  if (magic === 'MQ4W') return readMQ4W(bytes);
  throw new Error('not-model');
}

// arch: 'qwen3' | 'qwen4'; у записей до micro-qwen4 его нет — это micro-qwen3
export function localMeta() {
  try { const m = JSON.parse(localStorage.getItem('mq.local') || 'null'); return m && { arch: 'qwen3', ...m }; } catch { return null; }
}
export function localActive() {
  try { return localStorage.getItem('mq.model') === 'local' && !!localMeta(); } catch { return false; }
}
export function setLocalActive(on) {
  try {
    if (on) { localStorage.setItem('mq.model', 'local'); localStorage.setItem('mq.bits', String(localMeta().bits)); }
    else localStorage.removeItem('mq.model');
  } catch { /* без localStorage своя модель не держится между загрузками */ }
}
export async function saveLocal(name, bytes) {
  const h = readHeader(bytes);
  await tx('readwrite', (s) => s.put(bytes, KEY));
  localStorage.setItem('mq.local', JSON.stringify({ name, arch: h.arch, bits: h.bits, params: h.params, size: bytes.length }));
  return h;
}
export async function readLocal() {
  const b = await tx('readonly', (s) => s.get(KEY));
  return b ? new Uint8Array(b) : null;
}
