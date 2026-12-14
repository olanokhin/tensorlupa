// Which share card a page shows (no file access: the Docs middleware imports this inside the Astro build).
export const OG_DIR = 'media/og';   // inside web/ and on the site
// page path (as on the site, without the language prefix) → card key; '' is the landing
export const ogKey = (path) => (path.replace(/\/$/, '') || 'home').replace(/\//g, '-');
export const ogFile = (key, lang) => `${OG_DIR}/${key}.${lang}.png`;
// the image a page shows; the English landing keeps media/og.png, the card that is already shared around
export const ogImage = (lang, path) => `https://tensorlupa.com/${ogKey(path) === 'home' && lang === 'en' ? 'media/og.png' : ogFile(ogKey(path), lang)}`;
