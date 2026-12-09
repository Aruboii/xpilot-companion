
const CACHE_NAME = "xpilot-companion-v084";

const FILES = [
    "./",
    "./index.html",
    "./style.css",
    "./app.js",
    "./manifest.json",
    "./icon.svg"
];

self.addEventListener("install", event => {

    event.waitUntil(

        caches.open(CACHE_NAME)

            .then(cache =>

                cache.addAll(
                    FILES.map(file =>
                        new Request(file, {
                            cache: "reload"
                        })
                    )
                )
            )

            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", event => {

    event.waitUntil(

        caches.keys()

            .then(keys => Promise.all(

                keys
                    .filter(key =>
                        key.startsWith("xpilot-companion-") &&
                        key !== CACHE_NAME
                    )
                    .map(key => caches.delete(key))
            ))

            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", event => {

    if (event.request.method !== "GET") return;

    const url = new URL(event.request.url);

    if (url.origin !== self.location.origin) return;

    const allowed = FILES.some(file =>

        new URL(
            file,
            self.registration.scope
        ).pathname === url.pathname
    );

    if (!allowed) return;

    event.respondWith(

        fetch(event.request)

            .then(response => {

                if (response.ok) {

                    const copy = response.clone();

                    event.waitUntil(

                        caches.open(CACHE_NAME)

                            .then(cache =>

                                cache.put(
                                    event.request,
                                    copy
                                )
                            )
                    );
                }

                return response;
            })

            .catch(async () => {

                return (
                    await caches.match(event.request)
                ) || Response.error();
            })
    );
});

self.addEventListener(
    "notificationclick",
    event => {

        event.notification.close();

        event.waitUntil(

            self.clients.matchAll({
                type: "window",
                includeUncontrolled: true
            })

            .then(clients => {

                for (const client of clients) {

                    if (
                        client.url.startsWith(
                            self.registration.scope
                        ) &&
                        "focus" in client
                    ) {

                        return client.focus();
                    }
                }

                return self.clients.openWindow(
                    self.registration.scope
                );
            })
        );
    }
);
