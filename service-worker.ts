const CACHE_PREFIX = "solver";
const CACHE_NAME = `${CACHE_PREFIX}-v2`;

interface WorkerCacheEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface WorkerFetchEvent extends Event {
  request: Request;
  respondWith(response: Response | Promise<Response>): void;
}

interface WorkerMessageEvent extends Event {
  data: unknown;
  ports: MessagePort[];
  waitUntil(promise: Promise<unknown>): void;
}

interface WorkerScope {
  location: { origin: string };
  clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(
    type: "install",
    listener: (event: WorkerCacheEvent) => void,
  ): void;
  addEventListener(
    type: "activate",
    listener: (event: WorkerCacheEvent) => void,
  ): void;
  addEventListener(
    type: "message",
    listener: (event: WorkerMessageEvent) => void,
  ): void;
  addEventListener(
    type: "fetch",
    listener: (event: WorkerFetchEvent) => void,
  ): void;
}

const workerScope = globalThis as unknown as WorkerScope;

function isAppShellPath(request: Request): boolean {
  const { pathname } = new URL(request.url);
  return pathname === "/" || pathname === "/index.html";
}

async function stageCurrentApp(stageName: string): Promise<void> {
  await caches.delete(stageName);
  const stage = await caches.open(stageName);

  try {
    const indexResponse = await fetch("/index.html", { cache: "no-cache" });
    if (!indexResponse.ok) {
      throw new Error(`Could not fetch app shell (${indexResponse.status}).`);
    }

    const html = await indexResponse.clone().text();
    await stage.put("/", indexResponse.clone());
    await stage.put("/index.html", indexResponse.clone());

    const assetPaths = new Set<string>();
    const assetAttribute = /(?:src|href)=["']([^"']+)["']/g;
    for (const match of html.matchAll(assetAttribute)) {
      const assetUrl = new URL(match[1], workerScope.location.origin);
      if (
        assetUrl.origin === workerScope.location.origin &&
        /\.(?:js|css)(?:$|\?)/i.test(assetUrl.href)
      ) {
        assetPaths.add(`${assetUrl.pathname}${assetUrl.search}`);
      }
    }

    for (const assetPath of assetPaths) {
      const response = await fetch(assetPath, { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`Could not fetch app asset ${assetPath} (${response.status}).`);
      }
      await stage.put(assetPath, response);
    }
  } catch (error) {
    await caches.delete(stageName);
    throw error;
  }
}

async function promoteStage(stageName: string): Promise<void> {
  const stagedCache = await caches.open(stageName);
  const appCache = await caches.open(CACHE_NAME);
  const keys = await stagedCache.keys();

  for (const key of keys.filter((request) => !isAppShellPath(request))) {
    const response = await stagedCache.match(key);
    if (!response) {
      throw new Error(`Staged app asset ${key.url} is missing.`);
    }
    await appCache.put(key, response);
  }

  for (const key of keys.filter(isAppShellPath)) {
    const response = await stagedCache.match(key);
    if (!response) {
      throw new Error(`Staged app shell ${key.url} is missing.`);
    }
    await appCache.put(key, response);
  }
}

workerScope.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const stageName = `${CACHE_PREFIX}-stage-${crypto.randomUUID()}`;
      await stageCurrentApp(stageName);
      try {
        await promoteStage(stageName);
      } finally {
        await caches.delete(stageName);
      }
      await workerScope.skipWaiting();
    })(),
  );
});

workerScope.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter(
              (name) => name.startsWith(`${CACHE_PREFIX}-`) && name !== CACHE_NAME,
            )
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => workerScope.clients.claim()),
  );
});

workerScope.addEventListener("message", (event) => {
  const data = event.data as { type?: unknown } | null;
  if (data?.type !== "REFRESH_APP") return;

  event.waitUntil(
    (async () => {
      const stageName = `${CACHE_PREFIX}-stage-${crypto.randomUUID()}`;
      try {
        await stageCurrentApp(stageName);
        await promoteStage(stageName);
        event.ports[0]?.postMessage({ ok: true });
      } catch (error) {
        console.error("Could not refresh the offline app cache.", error);
        event.ports[0]?.postMessage({ ok: false });
      } finally {
        await caches.delete(stageName);
      }
    })(),
  );
});

workerScope.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== workerScope.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;

        const shell = await cache.match("/index.html");
        if (shell) return shell;

        try {
          return await fetch(request);
        } catch {
          return new Response("Offline", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response.ok) {
          try {
            await cache.put(request, response.clone());
          } catch (error) {
            console.error("Could not cache app response for offline use.", error);
          }
        }
        return response;
      } catch {
        return new Response("Offline", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    })(),
  );
});