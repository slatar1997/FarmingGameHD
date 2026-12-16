import { zoneOf, type Cell } from './grid'
import type { Game } from './state'

type Tree = Cell & {id:string;sprite:string;size:'small'|'medium'|'large';scale?:number}
export const naturalTrees:readonly Tree[]=[
  {id:'scenic-pine',x:20,y:22,sprite:'pine',size:'medium'},
  {id:'scenic-tree',x:28,y:28,sprite:'tree',size:'large'},
  {id:'scenic-pine-west',x:20,y:29,sprite:'pine',size:'medium'},
  {id:'scenic-pine-north',x:23,y:20,sprite:'pine',size:'small',scale:.82},
  {id:'scenic-willow',x:21,y:28,sprite:'tree_willow',size:'large'},
  {id:'scenic-maple',x:29,y:29,sprite:'tree_maple',size:'medium'},
  {id:'meadow-pine-west',x:19,y:23,sprite:'pine',size:'small',scale:.78},
  {id:'meadow-willow-south',x:23,y:31,sprite:'tree_willow',size:'medium',scale:.77},
  {id:'meadow-pine-east',x:31,y:24,sprite:'pine',size:'small',scale:.73},
  {id:'meadow-birch-north',x:27,y:19,sprite:'tree_birch',size:'small',scale:.72},
]
export const treeById=(id:string)=>naturalTrees.find(tree=>tree.id===id)
export const treePresent=(game:Game,id:string)=>!game.clearedTrees?.includes(id)
export const treeAt=(game:Game,cell:Cell)=>naturalTrees.find(tree=>
  tree.x===cell.x&&tree.y===cell.y&&treePresent(game,tree.id)&&game.zones.includes(zoneOf(tree)))
export function woodYield(tree:Tree){
  const base={small:1,medium:3,large:5}[tree.size]
  return base+((tree.x+tree.y)%2)
}
