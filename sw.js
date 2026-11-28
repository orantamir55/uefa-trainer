const CACHE = 'soccer-trainer-v2-schema-2.6';
const ASSETS = [
  './', './index.html', './css/styles.css', './js/app.js', './js/generator.js', './js/generator-v2.js', './scripts/allocate.mjs', './js/render-v2.js', './js/validator.js',
  './js/diagram.js', './js/diagram-sync.js', './js/parser.js', './js/i18n.js', './js/last-plan.js', './js/ages.js', './js/load.js',
  './i18n/he.json', './i18n/en.json',
  './data/drills.json', './data/session-formats.json', './data/game-principles.json',
  './data/age-categories.json', './data/rules-config.json', './data/vocabulary.json',
  './data/defaults.json', './data/parser-lexicon.json', './data/config.json', './data/schema.json', './data/id-catalog.json'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => cached))
  );
});
