import { animalIndex, baitIndex, buildingIndex, recipes, starterFeedPrice, timberIndex } from '../../data/catalogue'
import { timberTrees } from '../../data/timber'
import { climateAt } from './climate'
import { zoneOf } from './grid'
import { addXP, awardWood, earn, hasStock, type Game, type Stat } from './state'
import { naturalTrees, treePresent, woodYield } from './trees'

export const questTemplates={
  planted:{name:['Plant crops','ปลูกพืช'],sprite:'wheat-2',target:5,coins:12,xp:5},
  harvested:{name:['Harvest crops or fruit','เก็บเกี่ยวพืชหรือผลไม้'],sprite:'corn-2',target:4,coins:14,xp:6},
  fed:{name:['Feed farm animals','ให้อาหารสัตว์ในฟาร์ม'],sprite:'sack',target:3,coins:12,xp:5},
  collected:{name:['Collect livestock products','เก็บผลผลิตจากสัตว์'],sprite:'egg',target:3,coins:12,xp:5},
  crafted:{name:['Collect finished batches','เก็บสินค้าที่ผลิตเสร็จ'],sprite:'mill',target:2,coins:15,xp:6},
  sold:{name:['Sell goods','ขายสินค้า'],sprite:'ui-coin',target:5,coins:11,xp:5},
  orders:{name:['Deliver farm orders','ส่งออเดอร์ฟาร์ม'],sprite:'ui-orders',target:2,coins:16,xp:7},
  fishCaught:{name:['Land fish','ตกปลา'],sprite:'pond_perch',target:2,coins:14,xp:6},
  woodGathered:{name:['Gather wood','เก็บไม้'],sprite:'wood',target:3,coins:10,xp:5},
  sunnyPlant:{name:['Plant in sunny or mild weather','ปลูกพืชช่วงแดดหรือแดดอ่อน'],sprite:'carrot-2',target:4,coins:13,xp:6},
  warmHarvest:{name:['Harvest in spring or summer','เก็บเกี่ยวในฤดูใบไม้ผลิหรือฤดูร้อน'],sprite:'wheat-2',target:4,coins:14,xp:6},
} as const satisfies Partial<Record<Stat,{name:readonly string[];sprite:string;target:number;coins:number;xp:number}>>

export type QuestKind=keyof typeof questTemplates
export type GeneralQuest={kind:QuestKind;baseline:number;level:number}
export type QuestSlot={revision:number;availableAt:number;goal?:GeneralQuest}
export type GeneralQuestAction={type:'claimQuest'|'skipQuest';slot:number;revision:number}
const replacementDelay=60_000
const skipDelay=120_000

export function questPrize(goal:GeneralQuest){
  const template=questTemplates[goal.kind]
  const tier=Math.floor((goal.level-1)/10)
  return {threshold:template.target+tier,coins:template.coins+tier*3,xp:template.xp+tier,wood:goal.kind==='woodGathered'?2:0}
}
export const questProgress=(game:Game,goal:GeneralQuest)=>(game.stats[goal.kind]??0)-goal.baseline
export const nextQuestUpdate=(game:Game)=>game.quests?.reduce((time,slot)=>Math.min(time,slot.goal?Infinity:slot.availableAt),Infinity)??0

function available(game:Game,now:number):QuestKind[]{
  // Plots and the starter-seed recovery route are available even to a stranded farm.
  const kinds:QuestKind[]=['sold']
  const plots=game.objects.some(object=>object.definition==='plot')
  if(plots) kinds.push('planted','harvested')
  const livestock=game.herd.filter(animal=>animalIndex[animal.species])
  const canFeed=livestock.some(animal=>hasStock(game,{[animalIndex[animal.species].feed]:1})||
    animal.species==='chicken'&&game.coins>=starterFeedPrice)
  if(canFeed) kinds.push('fed')
  if(canFeed||livestock.some(animal=>animal.ready!==undefined)) kinds.push('collected')
  if(game.objects.some(object=>object.jobs.length>0 || buildingIndex[object.definition].kind==='machine' &&
    recipes.some(recipe=>recipe.building===object.definition&&recipe.level<=game.level&&hasStock(game,recipe.inputs)))) kinds.push('crafted')
  if(game.orders.some(slot=>slot.order)||game.coast?.boat?.shipment||game.coast?.boat?.receipt) kinds.push('orders')
  if(game.coast?.fishing && (game.coast.fishing.catch||game.stock.crumb_bait||game.coast.fishing.rod&&game.stock.river_lure||game.coins>=baitIndex.crumb_bait.cost))
    kinds.push('fishCaught')
  const availableWood=naturalTrees.filter(tree=>treePresent(game,tree.id)&&game.zones.includes(zoneOf(tree))&&
    !game.objects.some(object=>tree.x>=object.x&&tree.y>=object.y&&
      tree.x<object.x+buildingIndex[object.definition].size&&tree.y<object.y+buildingIndex[object.definition].size)).reduce((sum,tree)=>sum+woodYield(tree),0)
  const threshold=questPrize({kind:'woodGathered',level:game.level,baseline:0}).threshold
  const plantedWood=game.objects.reduce((sum,object)=>sum+(timberIndex[object.definition]?.yield??0),0)
  const saplingWood=timberTrees.reduce((sum,tree)=>sum+(game.saplings?.[tree.id]??0)*tree.yield,0)
  const needed=threshold-availableWood-plantedWood-saplingWood
  if(needed<=0||timberTrees.some(tree=>tree.level<=game.level&&Math.ceil(needed/tree.yield)*tree.cost<=game.coins))
    kinds.push('woodGathered')
  if(plots&&game.level>=4){
    const event=climateAt(now)
    if(event.weather==='sunny'||event.weather==='mild') kinds.push('sunnyPlant')
    if(event.season==='spring'||event.season==='summer') kinds.push('warmHarvest')
  }
  return kinds
}

export function refreshGeneralQuests(game:Game,now:number){
  if(nextQuestUpdate(game)>now) return
  const slots=game.quests??=Array.from({length:3},():QuestSlot=>({revision:1,availableAt:now}))
  const eligible=available(game,now)
  for(const [index,slot] of slots.entries()){
    if(slot.goal||slot.availableAt>now) continue
    const active=new Set(slots.flatMap(other=>other.goal?[other.goal.kind]:[]))
    const unused=eligible.filter(kind=>!active.has(kind))
    const choices=unused.length?unused:eligible
    const roll=Math.imul(slot.revision+index*17,1597334677)^Math.floor(slot.availableAt/60000)
    const kind=choices[(roll>>>0)%choices.length]
    slot.goal={kind,baseline:game.stats[kind]??0,level:game.level}
  }
}

export function generalQuestAction(game:Game,action:GeneralQuestAction,now:number):string|undefined{
  if(!Number.isInteger(action.slot)||action.slot<0||action.slot>=3) return 'unknown'
  const slot=game.quests?.[action.slot],goal=slot?.goal
  if(!slot||!goal||action.revision!==slot.revision) return 'claimed'
  const prize=questPrize(goal)
  if(action.type==='claimQuest'){
    if(questProgress(game,goal)<prize.threshold) return 'not-ready'
    earn(game,prize.coins)
    awardWood(game,prize.wood)
    addXP(game,prize.xp)
  }
  game.quests![action.slot]={revision:slot.revision+1,availableAt:now+(action.type==='claimQuest'?replacementDelay:skipDelay)}
}
