import { randomUUID } from 'node:crypto'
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
  return {
  define:{__FARM_SPRITE_IDS__:JSON.stringify(artIds),__FARM_BUILD__:JSON.stringify(build)},
  base:mode==='pages'?'/FarmingGameHD/':'/',
  plugins: [react(), tailwindcss(), {
    name:'farm-build-metadata',apply:'build',
    generateBundle(){
      this.emitFile({type:'asset',fileName:'version.json',source:JSON.stringify(build)})
      this.emitFile({type:'asset',fileName:workerMetadata,source:
        `self.addEventListener('message', event => { if(event.data?.type === 'FARM_BUILD') event.ports[0]?.postMessage(${JSON.stringify(build)}); });`})
      if(mode==='pages') this.emitFile({type:'asset',fileName:'.nojekyll',source:''})
    },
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
      globIgnores:['version.json','worker-build-*.js','**/node_modules/**/*','assets/assets-manifest.json','assets/scene-atlas.json',...atlasSources],
      cleanupOutdatedCaches:true,clientsClaim:true,dontCacheBustURLsMatching:/-[A-Za-z0-9_-]{8}\.[^.]+$/},
  })],
  build:{rollupOptions:{output:{manualChunks(id){if(id.includes('/node_modules/three/')) return 'three'}}}},
  }
})
