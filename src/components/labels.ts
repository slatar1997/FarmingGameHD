import type { Name } from '../data/catalogue'
export type Locale = 'en' | 'th'
export const label = (lang: Locale, name: Name) => name[lang==='th'?1:0]
export const tr = (lang: Locale, en: string, th: string) => lang==='th'?th:en
export const errors: Record<string,Name> = {
  'not-ready':['Still growing or processing.','ยังไม่พร้อมเก็บ'],
  'no-stock':['You need more ingredients.','วัตถุดิบไม่เพียงพอ'],
  'no-coins':['You need more coins.','เหรียญไม่เพียงพอ'],
  'full':['There is no storage or shelter space.','พื้นที่เก็บของหรือเลี้ยงสัตว์เต็ม'],
  'queue-full':['All production slots are occupied.','คิวผลิตเต็ม'],
  'locked':['Keep farming to unlock this.','ต้องเพิ่มระดับเพื่อปลดล็อก'],
  'locked-land':['Choose unlocked land or an adjacent zone.','เลือกที่ดินที่ปลดล็อกหรืออยู่ติดกัน'],
  'materials-full':['Make room in Material Storage.','เพิ่มที่ว่างในคลังวัสดุก่อน'],
  'tree-block':['Clear the natural tree before building here.','โค่นต้นไม้ธรรมชาติก่อนก่อสร้างตรงนี้'],
  'occupied':['This space is occupied.','พื้นที่นี้มีของอยู่แล้ว'],
  'bounds':['Outside the farm boundary.','อยู่นอกขอบเขตฟาร์ม'],
  'max':['Already at maximum.','ถึงระดับสูงสุดแล้ว'],
  'unknown':['That action is unavailable.','ยังทำรายการนี้ไม่ได้'],
  'read-only':['This tab is read-only.','แท็บนี้เปิดสำหรับอ่านเท่านั้น'],
  'claimed':['Reward already claimed.','รับรางวัลแล้ว'],
  'bad-quantity':['Choose a valid quantity.','เลือกจำนวนที่ถูกต้อง'],
  'recovery-unavailable':['Seed recovery is only available when you are stranded.','รับเมล็ดกู้เกมได้เมื่อไม่มีทางเลือกอื่น'],
}
export function countdown(ms:number) {
  const seconds=Math.max(0,Math.ceil(ms/1000))
  if(seconds<60) return seconds+'s'
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}

export function duration(lang:Locale,ms:number) {
  const seconds=Math.max(0,Math.ceil(ms/1000))
  if(lang==='en') return countdown(ms)
  if(seconds<60) return seconds+' วิ.'
  const minutes=Math.floor(seconds/60)
  return minutes+' นาที'+(seconds%60?' '+seconds%60+' วิ.':'')
}
