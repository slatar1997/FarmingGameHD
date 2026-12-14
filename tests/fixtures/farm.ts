import type { FarmObject, Game } from '../../src/game/core/state'

export const structure=(id:string,definition:string,x:number,y:number):FarmObject=>({id,definition,x,y,jobs:[],queueTier:0})

export function starterSave(time:number):Game{
  return {
    schemaVersion:1,coins:500,level:1,xp:0,stock:{wheat:6,corn:6,chicken_feed:2},warehouseTier:0,
    objects:[
      structure('home','farmhouse',22,21),structure('storage','warehouse',25,21),
      structure('henhouse','coop',27,23),structure('starter-mill','feed',21,26),
      ...Array.from({length:6},(_,i)=>structure('plot-'+(i+1),'plot',24+i%3,25+Math.floor(i/3))),
    ],
    herd:[{id:'hen-1',species:'chicken',shelter:'henhouse'},{id:'hen-2',species:'chicken',shelter:'henhouse'}],
    zones:[12],orders:Array.from({length:6},()=>({refillAt:time})),rng:375193,nextId:1,
    missions:[],lastTime:time,stats:{},achievements:[],
  }
}
