// Only the body material uses these sRGB values. The roof and mouldings
// keep their own finishes, independent of the driver profile.
export const paints=Object.freeze({
  Black:0x23262a,Silver:0xabb1b4,White:0xe4e2db,
  Tan:0xbda37e,Green:0x456554,Blue:0x345c85
})
export const defaultPlate='BORREGO'
export const validPaint=name=>Object.hasOwn(paints,name)?name:'Green'
const editable=text=>String(text??'').replace(/[^A-Za-z0-9 ]/g,'').toUpperCase().slice(0,7)
export const normalizePlate=text=>editable(text).trim()||defaultPlate

const colors=Object.keys(paints),symbols=' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const colorKey='anza-borrego.paint',plateKey='anza-borrego.plate'
const styleKey='anza-borrego.plateStyle'
function saved(key){
  try{return localStorage.getItem(key)}catch{return null}
}
function save(key,value){
  try{localStorage.setItem(key,value)}catch{ /* Session only. */ }
}

export function customization(panel){
  const label=panel.querySelector('#paint-name'),field=panel.querySelector('#registration')
  const hint=panel.querySelector('#plate-hint'),initialHint=hint.textContent
  const standard=panel.querySelector('#plate-white'),legacy=panel.querySelector('#plate-black')
  const styles=[standard,legacy]
  function setStyle(black,remember=true){
    legacy.checked=black
    standard.checked=!black
    field.classList.toggle('legacy',black)
    if(remember)save(styleKey,black?'black':'white')
  }
  for(const style of styles)style.addEventListener('change',()=>setStyle(style===legacy))
  setStyle(saved(styleKey)==='black',false)
  const buttons=colors.map(name=>panel.querySelector('#paint-'+name))
  let name=validPaint(saved(colorKey)),cursor=-1
  function select(color){
    name=color
    label.textContent=color
    buttons[colors.indexOf(color)].checked=true
  }
  buttons.forEach((button,i)=>{
    const color=colors[i]
    button.style.setProperty('--paint','#'+paints[color].toString(16).padStart(6,'0'))
    button.addEventListener('change',()=>{
      if(button.checked){select(color);save(colorKey,name)}
    })
  })
  select(name)
  field.value=normalizePlate(saved(plateKey))
  function done(){
    cursor=-1
    hint.textContent=initialHint
    field.value=normalizePlate(field.value)
    save(plateKey,field.value)
  }
  field.addEventListener('blur',done)
  field.addEventListener('input',()=>{
    const pos=editable(field.value.slice(0,field.selectionStart)).length
    field.value=editable(field.value)
    field.setSelectionRange(pos,pos)
    save(plateKey,normalizePlate(field.value))
  })
  field.addEventListener('pointerdown',()=>{if(cursor>=0)done()})
  function pad(pressed){
    const hit=i=>(pressed>>i)&1
    if(hit(1))setStyle(!legacy.checked)
    const delta=hit(5)-hit(4)
    if(delta){
      select(colors[(colors.indexOf(name)+delta+colors.length)%colors.length])
      save(colorKey,name)
    }
    if(hit(0)){
      if(cursor>=0){field.blur();return true}
      cursor=0
      field.focus()
      hint.textContent='← → position · ↑ ↓ character · A done'
    }
    if(cursor<0)return false
    if(pressed){
      cursor=(cursor+hit(15)-hit(14)+7)%7
      const chars=field.value.padEnd(7,' ').split('')
      const index=symbols.indexOf(chars[cursor])
      chars[cursor]=symbols[(index+hit(12)-hit(13)+symbols.length)%symbols.length]
      field.value=chars.join('')
      field.setSelectionRange(cursor,cursor+1)
      save(plateKey,normalizePlate(field.value))
    }
    return true
  }
  return {
    pad,field,buttons,styles,
    get style(){return legacy.checked?legacy:standard},
    get legacy(){return legacy.checked},
    get selected(){return buttons[colors.indexOf(name)]},
    get paint(){return name},
    get plate(){return normalizePlate(field.value)},
    disable(value){for(const control of [...buttons,field,...styles])control.disabled=value},
    blur(){field.blur();buttons[colors.indexOf(name)].blur();this.style.blur()}
  }
}
