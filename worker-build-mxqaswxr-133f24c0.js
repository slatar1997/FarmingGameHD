
const build = {"version":"0.3.9","id":"mxqaswxr-133f24c0"};
self.addEventListener('message', event => {
  if (event.data?.type === 'FARM_BUILD') event.ports[0]?.postMessage(build);
});
// Workbox installation failures are not otherwise exposed to a page as HTTP errors.
self.addEventListener('install', () => {
  const fetchAsset = self.fetch.bind(self);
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
      if (!response.ok) await report(input, response.status).catch(() => {});
      return response;
    } catch (error) {
      await report(input).catch(() => {});
      throw error;
    }
  };
  self.addEventListener('activate', () => { self.fetch = fetchAsset; }, {once:true});
});
