
const CACHE_NAME = "reyon-skt-v3";

const APP_FILES = [
    "./",
    "./index.html",
    "./style.css",
    "./app.js",
    "./manifest.json",
    "./icon-192.png",
    "./icon-512.png"
];

// Uygulama kurulurken dosyaları önbelleğe al
self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache =>
            cache.addAll(APP_FILES)
        )
    );

    self.skipWaiting();
});

// Yeni sürüm etkinleşirken eski önbelleği temizle
self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(
                keys
                    .filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            )
        )
    );

    self.clients.claim();
});

// Dosya isteklerini yönet
self.addEventListener("fetch", event => {
    if (event.request.method !== "GET") return;

    const url = new URL(event.request.url);

    if (url.origin !== self.location.origin) return;

    event.respondWith(
        caches.match(event.request).then(async cached => {
            if (cached) return cached;

            try {
                const response = await fetch(event.request);

                if (response.ok) {
                    const cache = await caches.open(CACHE_NAME);
                    cache.put(event.request, response.clone());
                }

                return response;
            } catch (error) {
                return new Response(
                    "İnternet bağlantısı yok ve dosya önbellekte bulunamadı.",
                    {
                        status: 503,
                        headers: {
                            "Content-Type": "text/plain; charset=utf-8"
                        }
                    }
                );
            }
        })
    );
});

// Bildirime tıklanınca uygulamayı aç
self.addEventListener("notificationclick", event => {
    event.notification.close();

    event.waitUntil(
        self.clients.matchAll({
            type: "window",
            includeUncontrolled: true
        }).then(async clients => {
            for (const client of clients) {
                if ("focus" in client) {
                    return client.focus();
                }
            }

            return self.clients.openWindow("./");
        })
    );
});
