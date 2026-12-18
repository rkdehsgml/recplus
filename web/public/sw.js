/**
 * [레크플러스 PWA 서비스 워커]
 * - 인터넷이 약한 MT·행사장에서도 기본 화면 껍데기(Shell)와 정적 에셋(아이콘, 게임 커버, 효과음 등)이
 *   끊기지 않고 열리도록 브라우저 캐시에 보관합니다.
 * - 사용자별 인증 상태가 섞일 수 있는 RSC(React Server Components) 요청은 절대 캐시하지 않습니다.
 */
const SHELL_CACHE = "recplus-shell-v3";
const RUNTIME_CACHE = "recplus-runtime-v3";
const STATIC_ASSET_PREFIXES = ["/_next/static/", "/icons/", "/games/", "/images/", "/sounds/", "/fonts/"];
const SHELL_PATHS = [
  "/",
  "/games",
  "/create",
  "/items",
  "/cuesheets",
  "/offline",
  "/manifest.webmanifest",
  "/icons/recplus-icon.svg",
  "/icons/recplus-maskable.svg",
];

function canCache(response) {
  return response && response.ok && response.type === "basic";
}

function cacheResponse(cacheName, request, response) {
  if (canCache(response)) {
    void caches.open(cacheName).then((cache) => cache.put(request, response.clone()));
  }
  return response;
}

function isOfflineReadyNavigation(pathname) {
  return pathname === "/"
    || pathname === "/games"
    || pathname === "/create"
    || pathname === "/items"
    || pathname === "/cuesheets"
    || pathname.startsWith("/play/");
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => Promise.allSettled(SHELL_PATHS.map((path) => cache.add(path))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith("recplus-") && key !== SHELL_CACHE && key !== RUNTIME_CACHE)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// Cache only the anonymous editor shell and its own versioned assets.
async function prepareEditor(path) {
  const cache = await caches.open(SHELL_CACHE);
  const response = await fetch(path, { credentials: "omit", cache: "no-cache" });
  if (!response.ok || response.redirected) return false;
  const html = await response.clone().text();
  const files = new Set(Array.from(html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+\.(?:js|css))"/g), match => match[1]));
  if (!files.size) return false;
  await Promise.all([...files].map(async file => {
    if (!await cache.match(file)) await cache.add(file);
  }));
  await cache.put(path, response);
  return true;
}

self.addEventListener("message", event => {
  if (!["prepare-editor","prepare-studio"].includes(event.data)) return;
  const path = event.data === "prepare-editor" ? "/offline/game" : "/offline/studio";
  event.waitUntil(prepareEditor(path).catch(async () => Boolean(await caches.match(path)))
    .then(ready => event.ports[0]?.postMessage(ready)));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // App Router의 RSC 응답이나 인증 요청은 사용자별 상태를 포함할 수 있어 캐시하지 않습니다.
  if (request.headers.has("RSC") || request.headers.has("Next-Router-State-Tree")) return;

  if (request.mode === "navigate" && ["/admin/content","/admin/games","/admin/guides","/admin/media","/offline/studio"].includes(url.pathname)) {
    event.respondWith(fetch(request).catch(async () => (await caches.match("/offline/studio")) || caches.match("/offline")));
    return;
  }

  if (request.mode === "navigate" && ["/admin/games/new", "/offline/game"].includes(url.pathname)) {
    event.respondWith(fetch(request).catch(async () => (await caches.match("/offline/game")) || caches.match("/offline")));
    return;
  }

  if (request.mode === "navigate" && isOfflineReadyNavigation(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => cacheResponse(RUNTIME_CACHE, request, response))
        .catch(async () => (await caches.match(request)) || (await caches.match("/offline"))),
    );
    return;
  }

  // 정적 번들 및 public/ 하위 에셋(아이콘, 게임 커버, 일러스트, 내장 효과음, 로컬 폰트)은 캐시 우선으로 응답합니다.
  const staticAsset = STATIC_ASSET_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
    || url.pathname === "/manifest.webmanifest";
  if (!staticAsset) return;

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request)
      .then((response) => cacheResponse(SHELL_CACHE, request, response))),
  );
});
