import * as THREE from 'three'

type Color = readonly [number,number,number,number]
const white:Color=[1,1,1,1]

export class QuadBatch {
  private geometry = new THREE.BufferGeometry()
  readonly mesh:THREE.Mesh
  private vertices=0
  private position!:THREE.BufferAttribute
  private uv!:THREE.BufferAttribute
  private color!:THREE.BufferAttribute

  constructor(material:THREE.Material,order:number,capacity:number,dynamic=true) {
    const usage=dynamic?THREE.DynamicDrawUsage:THREE.StaticDrawUsage
    this.position=new THREE.BufferAttribute(new Float32Array(capacity*18),3).setUsage(usage)
    this.uv=new THREE.BufferAttribute(new Float32Array(capacity*12),2).setUsage(usage)
    this.color=new THREE.BufferAttribute(new Float32Array(capacity*24),4).setUsage(usage)
    this.geometry.setAttribute('position',this.position)
    this.geometry.setAttribute('uv',this.uv)
    this.geometry.setAttribute('color',this.color)
    this.geometry.setDrawRange(0,0)
    this.mesh=new THREE.Mesh(this.geometry,material)
    this.mesh.frustumCulled=false
    this.mesh.renderOrder=order
  }

  clear(){this.vertices=0}

  quad(left:number,top:number,right:number,bottom:number,u0:number,v0:number,u1:number,v1:number,tint:Color=white){
    const i=this.vertices
    if(i+6>this.position.count) throw Error('Scene quad capacity exceeded')
    this.position.setXYZ(i,left,top,0)
    this.position.setXYZ(i+1,left,bottom,0)
    this.position.setXYZ(i+2,right,top,0)
    this.position.setXYZ(i+3,right,top,0)
    this.position.setXYZ(i+4,left,bottom,0)
    this.position.setXYZ(i+5,right,bottom,0)
    this.uv.setXY(i,u0,v0)
    this.uv.setXY(i+1,u0,v1)
    this.uv.setXY(i+2,u1,v0)
    this.uv.setXY(i+3,u1,v0)
    this.uv.setXY(i+4,u0,v1)
    this.uv.setXY(i+5,u1,v1)
    for(let j=i;j<i+6;j++) this.color.setXYZW(j,...tint)
    this.vertices+=6
  }

  finish(){
    this.geometry.setDrawRange(0,this.vertices)
    for(const attr of [this.position,this.uv,this.color]){
      if(!this.vertices) continue
      attr.clearUpdateRanges()
      attr.addUpdateRange(0,this.vertices*attr.itemSize)
      attr.needsUpdate=true
    }
  }

  dispose(){this.geometry.dispose()}
}
