// Which share card a page shows (no file access: the Docs middleware imports this inside the Astro build).
export const OG_DIR = 'media/og';   // inside web/ and on the site
// page path (as on the site, without the language prefix) → card key; '' is the landing
export const ogKey = (path) => (path.replace(/\/$/, '') || 'home').replace(/\//g, '-');
export const ogFile = (key, lang) => `${OG_DIR}/${key}.${lang}.png`;
// the image a page shows. Since the landing of 2026-12 the English landing has its own card too (home.en.png);
// media/og.png stays on the site for links shared before that
export const ogImage = (lang, path) => `https://tensorlupa.com/${ogFile(ogKey(path), lang)}`;
