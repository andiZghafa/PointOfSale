const CACHE_NAME = "pos-cache-v3";
const OFFLINE_PAGE = "/offline.html";
const MASTER_API_PATTERNS = [
    "/products",
    "/customers",
    "/pricing",
    "/categories",
    "/warehouses",
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.add(OFFLINE_PAGE)),
    );
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((k) => k !== CACHE_NAME)
                        .map((k) => caches.delete(k)),
                ),
            ),
    );
});

self.addEventListener("fetch", (event) => {
    const url = new URL(event.request.url);

    // Don't intercept cross-origin requests (e.g. Google Fonts) — let the browser handle those directly
    if (url.origin !== self.location.origin) {
        return;
    }

    // Cache-first for master data API
    if (MASTER_API_PATTERNS.some((p) => url.pathname.includes(p))) {
        event.respondWith(
            caches.open(CACHE_NAME).then((cache) =>
                fetch(event.request)
                    .then((response) => {
                        cache.put(event.request, response.clone());
                        return response;
                    })
                    .catch(() => cache.match(event.request)),
            ),
        );
        return;
    }

    const isTransactionRequest =
        url.pathname === "/dashboard/transactions" ||
        url.pathname.startsWith("/dashboard/transactions/");

    // Network-first for transaction pages and actions
    if (isTransactionRequest) {
        if (event.request.mode === "navigate") {
            event.respondWith(
                fetch(event.request).catch(() => caches.match(OFFLINE_PAGE)),
            );
            return;
        }

        event.respondWith(
            fetch(event.request).catch(
                () =>
                    new Response(JSON.stringify({ offline: true }), {
                        status: 503,
                        headers: { "Content-Type": "application/json" },
                    }),
            ),
        );
        return;
    }

    // Cache-first for static assets
    event.respondWith(
        caches
            .match(event.request)
            .then((cached) => cached || fetch(event.request)),
    );
});
