import type { Action } from './core/actions'
let audio:AudioContext|undefined
let last=0
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && audio?.state==='running') void audio.suspend().catch(()=>{})
})
const cues: Partial<Record<Action['type'],number[]>>={
  harvest:[523,659,784],collectFruit:[523,659,784],plant:[392,523],order:[523,659,784,1046],feed:[349,440],feedPet:[349,440],
  collectAnimal:[587,784],collectJob:[440,587,784],sell:[659,880],place:[330,440],expand:[392,523,659],
}
export function playCue(type:Action['type'], volume:number, muted:boolean){
  if(muted||!volume||document.hidden||performance.now()-last<90) return
  last=performance.now()
  try{
    audio??=new AudioContext()
    if(audio.state==='suspended') void audio.resume().catch(()=>{})
    const start=audio.currentTime
    const tones=cues[type]??[440]
    tones.forEach((frequency,index)=>{
      const oscillator=audio!.createOscillator()
      const envelope=audio!.createGain()
      const at=start+index*.045
      oscillator.type='sine'
      oscillator.frequency.value=frequency
      envelope.gain.setValueAtTime(.001,at)
      envelope.gain.exponentialRampToValueAtTime(.16*volume+.001,at+.013)
      envelope.gain.exponentialRampToValueAtTime(.001,at+.12)
      oscillator.connect(envelope).connect(audio!.destination)
      oscillator.start(at)
      oscillator.stop(at+.13)
      oscillator.onended=()=>{ oscillator.disconnect();envelope.disconnect() }
    })
  }catch{ /* Audio support does not block gameplay. */ }
}
