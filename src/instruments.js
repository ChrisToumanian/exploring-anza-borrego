import {createTrailMap} from './minimap.js'
import {mph,idleRPM,governorRPM} from './powertrain.js'
import './instruments.css'

const start=150,span=240,fullScale=5000
const point=(deg,r)=>{
  const a=deg*Math.PI/180
  return [110+Math.cos(a)*r,110+Math.sin(a)*r].map(n=>n.toFixed(2)).join(' ')
}
function arc(a,b,r=97) {
  return 'M'+point(a,r)+' A '+r+' '+r+' 0 '+(b-a>180?1:0)+' 1 '+point(b,r)
}
export function createInstruments(heightAt,travel,toggleRange) {
  const hud=document.getElementById('instruments')
  const overturned=document.getElementById('overturned')
  const pauseScreen=document.getElementById('paused')
  const map=createTrailMap(document.getElementById('trails'),heightAt,travel)
  let ticks=''
  for(let i=0;i<=fullScale/100;i++){
    const major=i%10===0
    const angle=start+span*i*100/fullScale
    // Clear the 4WD symbol and the range button at the sides of the dial.
    const pos=point(angle,i===10||i===40?77:73).split(' ')
    ticks+='<path stroke="white" opacity="'+(major?1:.69)+'" stroke-width="'+(major?2.3:1.4)+'" d="M'+point(angle,91)+' L'+point(angle,major?81:i%5?87:84)+'"/>'
    if(major)ticks+='<text x="'+pos[0]+'" y="'+pos[1]+'" fill="white" font-size="14" font-weight="600" text-anchor="middle" dy=".34em">'+i/10+'</text>'
  }
  const svg=document.getElementById('tachometer')
  // The native range switch needs to stay in the accessibility tree.
  svg.setAttribute('role','group')
  svg.innerHTML=`
    <path fill="none" stroke="#fff" stroke-opacity=".40" stroke-width="2" d="${arc(start,start+span)}"/>
    <path fill="none" stroke="white" stroke-width="3" stroke-dasharray="2 2" d="${arc(start+span*governorRPM/fullScale,start+span,102)}"/>
    <path id="sweep" fill="none" stroke="white" stroke-width="4" pathLength="${fullScale}" d="${arc(start,start+span)}"/>
    ${ticks}
    <path id="needle" fill="white" stroke="black" stroke-width="1" stroke-opacity=".65" d="M189 110 L212 105 L212 115Z"/>
    <g text-anchor="middle" fill="white" font-family="Arial, sans-serif" font-weight="700">
      <text x="110" y="64" font-size="11" letter-spacing="1.1">×1000 RPM</text>
      <circle cx="110" cy="105" r="22" stroke="white" stroke-width="1.6" fill="black" fill-opacity=".33"/>
      <text id="gear" x="110" y="105" dy=".35em" font-size="31">1</text>
      <g id="four-wheel-drive" transform="translate(59 98)">
        <path stroke="white" stroke-width="2.2" d="M-10 -8H10M-10 8H10M0 -8V8"/>
        <circle cy="-8" r="3.3"/><circle cy="8" r="3.3"/>
        <rect x="-13" y="-13" width="5" height="10" rx="1.4"/><rect x="8" y="-13" width="5" height="10" rx="1.4"/>
        <rect x="-13" y="3" width="5" height="10" rx="1.4"/><rect x="8" y="3" width="5" height="10" rx="1.4"/>
        <text y="28" font-size="12" letter-spacing=".8">4WD</text>
      </g>
    </g>
    <foreignObject x="144" y="84" width="35" height="43">
      <button xmlns="http://www.w3.org/1999/xhtml" id="drive-range" type="button"
        aria-label="Low range" aria-pressed="false" aria-keyshortcuts="L" title="Toggle high / low range (L)">
        <span>HI</span><span>LO</span>
      </button>
    </foreignObject>
    <g transform="translate(70 193) skewX(-10) scale(.89 1)" font-family="Arial, sans-serif" font-weight="700" font-size="72" letter-spacing="-1" fill="white">
      <text id="ghost" opacity=".31">0</text><text id="speed" text-anchor="end" x="78">0</text>
    </g>
    <text text-anchor="end" x="190" y="181" font-size="13" font-weight="700" font-style="italic" fill="#fff" letter-spacing="1">MPH</text>
  `
  const needle=svg.querySelector('#needle'),sweep=svg.querySelector('#sweep')
  const speed=svg.querySelector('#speed'),gear=svg.querySelector('#gear'),ghost=svg.querySelector('#ghost')
  const rangeButton=svg.querySelector('#drive-range')
  rangeButton.disabled=!toggleRange
  rangeButton.addEventListener('click',()=>toggleRange?.())
  // Keep Space for braking after a pointer press. When tabbed to the
  // button, allow keyboard activation without also braking or repeating.
  rangeButton.addEventListener('mousedown',e=>e.preventDefault())
  rangeButton.addEventListener('keydown',e=>{
    if(e.code!=='Enter'&&e.code!=='Space')return
    e.stopPropagation()
    if(e.repeat)e.preventDefault()
  })
  let rev=idleRPM,prevRPM=-1,lastSpeed=-1,lastGear='',lastLow=false
  function update(dt,s,range,rpm) {
    if(overturned.hidden===s.overturned)overturned.hidden=!s.overturned
    map.draw(s)
    rev+=(Math.min(fullScale,s.engineRPM??rpm)-rev)*(1-Math.exp(-dt*14))
    const value=Math.round(rev)
    if(prevRPM!==value){
      needle.setAttribute('transform','rotate('+(start+span*value/fullScale)+' 110 110)')
      sweep.setAttribute('stroke-dasharray',value+' '+fullScale)
      prevRPM=value
    }
    const indicated=mph(s.speed)
    const selected=s.gear??(s.wheelSpeed<-.13?-1:range+1)
    const letter=selected<0?'R':selected===0?'N':(s.manual?'M':'')+selected
    const low=!!s.lowRange
    if(lastSpeed===indicated&&lastGear===letter&&lastLow===low)return
    if(lastSpeed!==indicated){
      ghost.style.display=indicated<10?'':'none'
      speed.textContent=indicated
      lastSpeed=indicated
    }
    if(letter!==lastGear){
      gear.textContent=letter
      gear.setAttribute('font-size',letter.length>1?'23':'31')
      lastGear=letter
    }
    if(lastLow!==low){
      rangeButton.setAttribute('aria-pressed',String(low))
      lastLow=low
    }
    const mode=selected<0?'reverse':selected===0?'neutral':(s.manual?'manual gear ':'gear ')+selected
    svg.setAttribute('aria-label',indicated+' miles per hour, '+mode+', '+(low?'low':'high')+' range, four-wheel drive')
  }
  function pause(value) {
    if(value)map.leave()
    hud.hidden=value
    pauseScreen.hidden=!value
    document.body.classList.toggle('stopped',value)
  }
  return {update,pause,invalidate:map.invalidate}
}
