import * as THREE from 'three'

type Color = readonly [number,number,number,number]
const white:Color=[1,1,1,1]

export class QuadBatch {
  private geometry = new THREE.BufferGeometry()
  readonly mesh:THREE.Mesh
  private vertices=0
  private position:THREE.BufferAttribute
  private uv:THREE.BufferAttribute
  private color:THREE.BufferAttribute
  private indices:THREE.BufferAttribute

  constructor(material:THREE.Material,order:number,capacity:number,dynamic=true,selectable=false) {
    const usage=dynamic?THREE.DynamicDrawUsage:THREE.StaticDrawUsage
    this.position=new THREE.BufferAttribute(new Float32Array(capacity*12),3).setUsage(usage)
    this.uv=new THREE.BufferAttribute(new Float32Array(capacity*8),2).setUsage(usage)
    this.color=new THREE.BufferAttribute(new Float32Array(capacity*16),4).setUsage(usage)
    const indices=new Uint16Array(capacity*6)
    for(let i=0;i<capacity;i++) this.indexQuad(indices,i,i*4)
    this.indices=new THREE.BufferAttribute(indices,1).setUsage(selectable?THREE.DynamicDrawUsage:THREE.StaticDrawUsage)
    this.geometry.setIndex(this.indices)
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
    if(i+4>this.position.count) throw Error('Scene quad capacity exceeded')
    this.position.setXYZ(i,left,top,0)
    this.position.setXYZ(i+1,left,bottom,0)
    this.position.setXYZ(i+2,right,top,0)
    this.position.setXYZ(i+3,right,bottom,0)
    this.uv.setXY(i,u0,v0)
    this.uv.setXY(i+1,u0,v1)
    this.uv.setXY(i+2,u1,v0)
    this.uv.setXY(i+3,u1,v1)
    for(let j=i;j<i+4;j++) this.color.setXYZW(j,...tint)
    this.vertices+=4
  }

  finish(){
    this.geometry.setDrawRange(0,this.vertices*3/2)
    if(!this.vertices) return
    this.upload(this.position,this.vertices*this.position.itemSize)
    this.upload(this.uv,this.vertices*this.uv.itemSize)
    this.upload(this.color,this.vertices*this.color.itemSize)
  }

  showQuads(quads:readonly number[]){
    const indices=this.indices.array as Uint16Array
    for(let i=0;i<quads.length;i++) this.indexQuad(indices,i,quads[i]*4)
    const count=quads.length*6
    this.geometry.setDrawRange(0,count)
    if(count) this.upload(this.indices,count)
  }

  private indexQuad(indices:Uint16Array,quad:number,first:number){
    const i=quad*6
    indices[i]=first
    indices[i+1]=first+1
    indices[i+2]=first+2
    indices[i+3]=first+2
    indices[i+4]=first+1
    indices[i+5]=first+3
  }

  private upload(attribute:THREE.BufferAttribute,count:number){
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0,count)
    attribute.needsUpdate=true
  }

  dispose(){this.geometry.dispose()}
}
