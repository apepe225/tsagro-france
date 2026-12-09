/* Service worker minimal : requis pour l'installation sur l'écran d'accueil. Aucun cache, tout passe par le réseau. */
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil((self.caches?caches.keys().then(function(k){return Promise.all(k.map(function(n){return caches.delete(n);}));}):Promise.resolve()).then(function(){return self.clients.claim();})); });
self.addEventListener('fetch', function(){});
