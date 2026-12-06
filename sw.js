/* Service worker minimal : requis pour l'installation sur l'écran d'accueil. Aucun cache, tout passe par le réseau. */
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function(){});
