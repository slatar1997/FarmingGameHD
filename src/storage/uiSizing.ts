export const uiSizeOptions=[
  {id:'overall',min:80,max:130,name:['Overall UI Scale','ขนาด UI โดยรวม']},
  {id:'controls',min:80,max:150,name:['Control Button Size','ขนาดปุ่มควบคุม']},
  {id:'text',min:90,max:130,name:['Text Size','ขนาดตัวอักษร']},
  {id:'bubbles',min:80,max:130,name:['Product Bubble Size','ขนาดฟองผลผลิต']},
] as const
export type UiSize=Record<(typeof uiSizeOptions)[number]['id'],number>
export const defaultUiSize:UiSize={overall:100,controls:100,text:100,bubbles:100}

export function loadUiSize(value:Partial<UiSize>|undefined):UiSize{
  const size={...defaultUiSize}
  for(const {id,min,max} of uiSizeOptions){
    const percent=value?.[id]
    if(typeof percent==='number' && Number.isFinite(percent))
      size[id]=Math.max(min,Math.min(max,Math.round(percent/5)*5))
  }
  return size
}
