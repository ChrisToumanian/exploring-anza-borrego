// Dev only. Keep the same camera, light, tracks and loaded survey for A/B.
export function splitComparison(signal,redraw){
  const uniform={value:1}
  const button=document.createElement('button')
  button.type='button'
  button.title='Toggle Split Mountain materials (V)'
  button.style.cssText='position:absolute;top:var(--space);left:var(--space);pointer-events:auto;cursor:pointer;background:#1c1411bf;color:#fff9ee;border:1px solid #fff7e455;border-radius:5px;padding:8px 12px;font:600 13px "Segoe UI",sans-serif'
  function display(){
    button.textContent=uniform.value?'V  ·  Split Mountain detail':'V  ·  Original terrain'
    button.setAttribute('aria-pressed',String(!!uniform.value))
  }
  function toggle(){
    uniform.value=1-uniform.value
    display()
    redraw()
  }
  display()
  document.getElementById('instruments').append(button)
  button.addEventListener('click',()=>{toggle();button.blur()},{signal})
  window.addEventListener('keydown',e=>{
    if(e.code!=='KeyV'||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
    if(e.target.isContentEditable||e.target.matches?.('input,textarea,select'))return
    toggle()
  },{signal})
  signal?.addEventListener('abort',()=>button.remove(),{once:true})
  return uniform
}
