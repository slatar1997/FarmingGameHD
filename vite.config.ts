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
export default defineConfig(({mode})=>({
  define:{__FARM_SPRITE_IDS__:JSON.stringify(artIds)},
  base:mode==='pages'?'/FarmingGameHD/':'/',
  plugins: [react(), tailwindcss(), VitePWA({
    registerType:'prompt',
    manifest:{
      name:'Farm Village',short_name:'Farm Village',description:'An offline isometric farming game.',
      display:'standalone',orientation:'landscape',theme_color:'#29483d',background_color:'#29483d',
      icons:[{src:'farm-192.png',sizes:'192x192',type:'image/png'},{src:'farm-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}],
    },
    workbox:{globPatterns:['**/*.{js,css,html,png,webp,woff,woff2,json,txt,mp3,ogg,wav,webmanifest}'],
      // Sprite identifiers and atlas frames are already compiled into the cached game bundle.
      globIgnores:['**/node_modules/**/*','assets/assets-manifest.json','assets/scene-atlas.json',...atlasSources],
      cleanupOutdatedCaches:true,clientsClaim:true,dontCacheBustURLsMatching:/-[A-Za-z0-9_-]{8}\.[^.]+$/},
  })],
  build:{rollupOptions:{output:{manualChunks(id){if(id.includes('/node_modules/three/')) return 'three'}}}},
}))
