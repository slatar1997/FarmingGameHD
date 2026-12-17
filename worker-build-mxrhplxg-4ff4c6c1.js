
const build = {"version":"0.3.10","id":"mxrhplxg-4ff4c6c1"};
const suffix = '-precache-v2-' + self.registration.scope;
const buildCache = "farm-village-mxrhplxg-4ff4c6c1" + suffix;
async function cleanCaches(source) {
  if (!source || self.registration.waiting || self.registration.installing) return 0;
  const clients = await self.clients.matchAll({ type: 'all', includeUncontrolled: true });
  if (clients.some(client => client.id !== source.id && client.url.startsWith(self.registration.scope))) return 0;
  const names = await caches.keys();
  if (self.registration.waiting || self.registration.installing || !names.includes(buildCache)) return 0;
  let removed = 0;
  for (const name of names) {
    if (!name.endsWith(suffix)) continue;
    const prefix = name.slice(0, -suffix.length);
    const id = /^farm-village-([a-z0-9]+)-[a-f0-9]{8}$/.exec(prefix);
    if (prefix === 'workbox' || (id && parseInt(id[1], 36) < parseInt(build.id.split('-')[0], 36))) {
      if (await caches.delete(name)) removed++;
    }
  }
  return removed;
}
self.addEventListener('message', event => {
  if (event.data?.type === 'FARM_BUILD') event.ports[0]?.postMessage(build);
  if (event.data?.type === 'FARM_CLEAN_CACHES' && event.data.build === build.id) {
    event.waitUntil(cleanCaches(event.source).then(
      count => event.ports[0]?.postMessage(count), () => event.ports[0]?.postMessage(0)));
  }
});
// Workbox installation failures are not otherwise exposed to a page as HTTP errors.
self.addEventListener('install', () => {
  const fetchAsset = self.fetch.bind(self);
  const previouslyCached = caches.has(buildCache).catch(() => true);
  const abandon = async () => { if (!await previouslyCached) await caches.delete(buildCache); };
  async function report(input, status) {
    const url = new URL(input instanceof Request ? input.url : input, self.location.href);
    if (url.origin !== self.location.origin) return;
    const clients = await self.clients.matchAll({type:'window', includeUncontrolled:true});
    for (const client of clients) {
      if (client.url.startsWith(self.registration.scope)) {
        client.postMessage({type:'FARM_INSTALL_ERROR', build:build.id, path:url.pathname, status});
      }
    }
  }
  self.fetch = async (input, options) => {
    try {
      const response = await fetchAsset(input, options);
      if (!response.ok) {
        await report(input, response.status).catch(() => {});
        await abandon().catch(() => {});
      }
      return response;
    } catch (error) {
      await report(input).catch(() => {});
      await abandon().catch(() => {});
      throw error;
    }
  };
  self.addEventListener('activate', () => { self.fetch = fetchAsset; }, {once:true});
});
