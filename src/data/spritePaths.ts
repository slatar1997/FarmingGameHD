// Only filenames are needed in the game. The full manifest remains in the asset pipeline.
declare const __FARM_SPRITE_IDS__: string[]
const sprites=new Set(__FARM_SPRITE_IDS__)
export const spritePath=(id:string) => sprites.has(id)?'/assets/'+id+'.png':undefined
