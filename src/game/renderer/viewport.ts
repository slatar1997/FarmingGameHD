import type { Cell } from '../core/grid'

/** The fallback rotates the entire logical viewport clockwise, including its hit targets. */
export function viewportCoordinates(element:Element){
  const bounds=element.getBoundingClientRect()
  const rotated=Boolean(element.closest('[data-rotated="true"]'))
  return {
    local: (x:number,y:number):Cell=>rotated
      ? {x:y-bounds.top,y:bounds.right-x}
      : {x:x-bounds.left,y:y-bounds.top},
    client: ({x,y}:Cell):Cell=>rotated
      ? {x:bounds.right-y,y:bounds.top+x}
      : {x:bounds.left+x,y:bounds.top+y},
    box: (box:DOMRect)=>{
      if(rotated) return {left:box.top-bounds.top,top:bounds.right-box.right,
        right:box.bottom-bounds.top,bottom:bounds.right-box.left}
      return {left:box.left-bounds.left,top:box.top-bounds.top,
        right:box.right-bounds.left,bottom:box.bottom-bounds.top}
    },
  }
}
