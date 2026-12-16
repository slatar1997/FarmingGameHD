import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { version } from './package.json'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import art from './public/assets/assets-manifest.json'

const atlasSources=Object.values(art as Record<string,{path:string;atlasOnly?:boolean}>)
  .filter(asset=>asset.atlasOnly)
  .map(asset=>asset.path.slice(1))
const artIds=Object.keys(art)
if(Object.entries(art).some(([id,asset])=>asset.path!=='/assets/'+id+'.png')){
  throw Error('The sprite path must match its asset ID.')
}
export default defineConfig(({mode,command})=>{
  const build={version,id:command==='build'?Date.now().toString(36)+'-'+randomUUID().slice(0,8):'dev'}
  const workerMetadata='worker-build-'+build.id+'.js'
  const shell='shell-'+build.id+'.html'
  let output:string
  const versionJson=JSON.stringify(build)
  return {
  define:{__FARM_SPRITE_IDS__:JSON.stringify(artIds),__FARM_BUILD__:JSON.stringify(build)},
  base:mode==='pages'?'/FarmingGameHD/':'/',
  plugins: [react(), tailwindcss(), {
    name:'farm-build-metadata',apply:'build',enforce:'post',
    configResolved(config){output=resolve(config.root,config.build.outDir)},
    generateBundle:{order:'post',handler(_options,bundle){
      const entry=bundle['index.html']
      if(!entry||entry.type!=='asset') throw Error('The release has no HTML entry.')
      this.emitFile({type:'asset',fileName:shell,source:entry.source})
      this.emitFile({type:'asset',fileName:'version.json',source:versionJson})
      this.emitFile({type:'asset',fileName:workerMetadata,source:`
const build = ${versionJson};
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
`})
      if(mode==='pages') this.emitFile({type:'asset',fileName:'.nojekyll',source:''})
    }},
  }, VitePWA({
    registerType:'prompt',injectRegister:false,
    manifest:{
      name:'Farm Village',short_name:'Farm Village',description:'An offline isometric farming game.',
      display:'standalone',display_override:['fullscreen','standalone'],orientation:'landscape',theme_color:'#29483d',background_color:'#29483d',
      icons:[{src:'farm-192.png',sizes:'192x192',type:'image/png'},{src:'farm-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}],
    },
    workbox:{globPatterns:['**/*.{js,css,html,png,webp,woff,woff2,json,txt,mp3,ogg,wav,webmanifest}'],
      // Sprite identifiers and atlas frames are already compiled into the cached game bundle.
      importScripts:[workerMetadata],
      navigateFallback:shell,
      manifestTransforms:[async entries=>{
        const manifest=await Promise.all(entries.map(async entry=>({
          ...entry,integrity:'sha256-'+createHash('sha256').update(await readFile(resolve(output,entry.url))).digest('base64'),
        })))
        return {manifest}
      }],
      globIgnores:['version.json','index.html','worker-build-*.js','**/node_modules/**/*','assets/assets-manifest.json','assets/scene-atlas.json',...atlasSources],
      cleanupOutdatedCaches:true,clientsClaim:true,dontCacheBustURLsMatching:/-[A-Za-z0-9_-]{8}\.[^.]+$/},
  })],
  build:{rollupOptions:{output:{manualChunks(id){if(id.includes('/node_modules/three/')) return 'three'}}}},
  }
})
