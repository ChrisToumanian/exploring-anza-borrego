// Dev only. Keep the same camera, light, tracks and loaded survey for A/B.
export let splitMuted=false

export function splitComparison(signal,redraw){
  const uniform={value:1,photo:false}
  // Read pixels only on request, immediately after film and before
  // WebGL releases the drawing buffer. No HUD or global display capture.
  uniform.saveFrame=(canvas,x,z)=>{
    uniform.photo=false
    const mode=uniform.value?'sculpted':'original'
    const file='Split-Mountain-'+Math.round(x)+'_'+Math.round(z)+'-'+mode+'.jpg'
    canvas.toBlob(blob=>{
      if(!blob)return
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob)
      link.download=file
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    },'image/jpeg',.96)
  }
  const group=document.createElement('div')
  group.style.cssText='position:absolute;top:var(--space);left:var(--space);display:flex;gap:6px'
  const button=document.createElement('button')
  button.type='button'
  button.title='Toggle sculpted canyon relief (V) · Hide instruments (H) · Save photo (P)'
  button.style.cssText='pointer-events:auto;cursor:pointer;background:#1c1411bf;color:#fff9ee;border:1px solid #fff7e455;border-radius:5px;padding:8px 12px;font:600 13px "Segoe UI",sans-serif'
  const sound=button.cloneNode()
  sound.title='Toggle game audio (B)'
  const key='split-mountain-muted'
  try{splitMuted=sessionStorage.getItem(key)==='1'}catch{}
  function display(){
    button.textContent=uniform.value?'V  ·  Sculpted canyon':'V  ·  Original terrain'
    button.setAttribute('aria-pressed',String(!!uniform.value))
    sound.textContent=splitMuted?'B  ·  Unmute':'B  ·  Mute'
  }
  function toggleAudio(){
    splitMuted=!splitMuted
    try{sessionStorage.setItem(key,splitMuted?'1':'0')}catch{}
    display()
  }
  function toggle(){
    uniform.value=1-uniform.value
    uniform.changeSurvey?.(uniform.value)
    display()
    redraw()
  }
  display()
  group.append(button,sound)
  const hud=document.getElementById('instruments')
  hud.append(group)
  button.addEventListener('click',()=>{toggle();button.blur()},{signal})
  sound.addEventListener('click',()=>{toggleAudio();sound.blur()},{signal})
  window.addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
    if(e.target.isContentEditable||e.target.matches?.('input,textarea,select'))return
    if(e.code==='KeyV')toggle()
    if(e.code==='KeyB')toggleAudio()
    if(e.code==='KeyH')hud.hidden=!hud.hidden
    if(e.code==='KeyP'){uniform.photo=true;redraw()}
  },{signal})
  signal?.addEventListener('abort',()=>{group.remove();hud.hidden=false;splitMuted=false},{once:true})
  return uniform
}
