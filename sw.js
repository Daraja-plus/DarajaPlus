/* DarajaPlus — service de cache de l'application.
   Objectif : l'application s'ouvre même avec une connexion faible ou coupée.
   Les données (Supabase et autres services externes) ne sont jamais mises en cache : elles restent en ligne. */

const CACHE = 'daraja-app-v54';
/* Polices du design (Google Fonts) : copie à part, pour que le texte garde sa forme hors ligne. */
const FONTS = 'daraja-fonts-v1';
const SHELL = [
  './',
  'index.html',
  'offline.html',
  'manifest.webmanifest',
  'css/style.css',
  'js/config.js',
  'js/api.js',
  'js/ui.js',
  'js/geo.js',
  'js/push.js',
  'js/photo.js',
  'js/app.js',
  'js/categories.js',
  'js/public.js',
  'js/admin.js',
  'js/host-agent.js',
  'js/beneficiary.js',
  'js/presentation.js',
  'js/partner.js',
  'js/feed.js',
  'js/cite.js',
  'js/boot.js',
  'js/offline.js',
  'assets/logo-daraja.png',
  'assets/affiche-daraja-plus.webp',
  'assets/icon-192.png',
  'assets/icon-512.png',
  /* Icônes compactes (13 × ~3 Ko) : les tuiles complètes se mettent en cache à leur première visite. */
  'assets/icons/administrateur-sq.webp', 'assets/icons/hote-sq.webp', 'assets/icons/partenaire-sq.webp', 'assets/icons/agent-sq.webp',
  'assets/icons/ba-sq.webp', 'assets/icons/bb-sq.webp', 'assets/icons/bg-sq.webp', 'assets/icons/mpme-sq.webp',
  'assets/icons/cite-sq.webp', 'assets/icons/zone-sq.webp', 'assets/icons/quartier-sq.webp', 'assets/icons/rue-sq.webp',
  'assets/icons/carrefour-sq.webp'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(SHELL); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== FONTS; }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

/* Page principale : en ligne d'abord (version la plus récente), sinon la copie enregistrée.
   S'il n'existe aucune copie pour l'adresse demandée, la page « hors ligne » s'affiche. */
function networkFirst(req) {
  return fetch(req)
    .then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    })
    .catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        var root = new URL('./', self.location.href).pathname;
        var path = new URL(req.url).pathname;
        var isApp = path === root || path === root + 'index.html';
        return (isApp ? caches.match('index.html') : Promise.resolve(null))
          .then(function (shell) { return shell || caches.match('offline.html'); });
      });
    });
}

/* Fichiers de l'application (CSS, JavaScript, images) : affichage immédiat depuis la copie,
   puis mise à jour en arrière-plan pour la visite suivante. */
function staleWhileRevalidate(req) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(req).then(function (hit) {
      var network = fetch(req).then(function (res) {
        if (res.ok) cache.put(req, res.clone());
        return res;
      }).catch(function () { return hit; });
      return hit || network;
    });
  });
}

/* Polices : copie conservée, utilisée d'abord ; mise à jour en arrière-plan. Seules ces deux adresses sont concernées. */
function fontsCache(req) {
  return caches.open(FONTS).then(function (cache) {
    return cache.match(req).then(function (hit) {
      var network = fetch(req).then(function (res) {
        if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
      }).catch(function () { return hit; });
      return hit || network;
    });
  });
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(fontsCache(req));
    return;
  }
  /* Supabase et les autres services : pas de cache. */
  if (url.origin !== self.location.origin) return;

  var isPage = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  event.respondWith(isPage ? networkFirst(req) : staleWhileRevalidate(req));
});

/* Notifications sur téléphone : le message reçu est volontairement générique. */
self.addEventListener('push', function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  var title = data.title || 'DarajaPlus';
  var options = {
    body: data.body || 'Vous avez une nouvelle notification.',
    icon: 'assets/icon-192.png',
    badge: 'assets/icon-192.png',
    tag: 'daraja-notification',
    renotify: true,
    data: { url: data.url || './#/notifications' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

/* Un clic sur l'alerte ouvre l'application sur la page des notifications. */
self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = new URL((event.notification.data && event.notification.data.url) || './#/notifications', self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c.url.indexOf(self.registration.scope) === 0 && 'focus' in c) {
          return c.focus().then(function (w) { return (w && w.navigate) ? w.navigate(target) : w; });
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
