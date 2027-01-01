import {createTrailMap} from './minimap.js'
import {mph} from './powertrain.js'
import './instruments.css'

const start=132, span=244
const point=(deg,r)=>{
  const a=deg*Math.PI/180
  return [110+Math.cos(a)*r,110+Math.sin(a)*r].map(n=>n.toFixed(2)).join(' ')
}
function arc(a,b,r=97) {
  return 'M'+point(a,r)+' A '+r+' '+r+' 0 '+(b-a>180?1:0)+' 1 '+point(b,r)
}
export function createInstruments(heightAt,travel) {
  const hud=document.getElementById('instruments')
  const pauseScreen=document.getElementById('paused')
  const map=createTrailMap(document.getElementById('trails'),heightAt,travel)
  let ticks=''
  for(let i=0;i<=40;i++){
    const major=i%10===0
    const angle=start+span*i/40
    const color=i>=35?'#ff7355':'#fff'
    const pos=point(angle,71).split(' ')
    ticks+='<path stroke="'+color+'" opacity="'+(major?1:.69)+'" stroke-width="'+(major?2.3:1.4)+'" d="M'+point(angle,91)+' L'+point(angle,major?81:i%5?87:84)+'"/>'
    if(major)ticks+='<text x="'+pos[0]+'" y="'+pos[1]+'" fill="'+color+'" font-size="14" font-weight="600" text-anchor="middle" dy=".34em">'+i/10+'</text>'
  }
  const svg=document.getElementById('tachometer')
  svg.innerHTML=`
    <path fill="none" stroke="#fff" stroke-opacity=".40" stroke-width="2" d="${arc(start,start+span)}"/>
    <path fill="none" stroke="#f75e41" stroke-width="4" d="${arc(start+span*.875,start+span)}"/>
    <path id="sweep" fill="none" stroke="white" stroke-width="4" pathLength="4000" d="${arc(start,start+span)}"/>
    ${ticks}
    <path id="needle" fill="#fff7e9" d="M127 107 L212 110 L127 113Z"/>
    <circle cx="110" cy="110" r="18" stroke="#ffc561" stroke-width="1.7" fill="#15100dc9"/>
    <text id="gear" text-anchor="middle" x="110" y="119" font-size="25" fill="#ffd079" font-style="italic" font-weight="600">1</text>
    <g transform="translate(83 188) skewX(-10) scale(.89 1)" font-family="Arial, sans-serif" font-weight="700" font-size="72" letter-spacing="-3" fill="white">
      <text id="ghost" opacity=".31">0</text><text id="speed" text-anchor="end" x="74">0</text>
    </g>
    <text text-anchor="end" x="192" y="166" font-size="13" font-weight="700" font-style="italic" fill="#fff" letter-spacing=".8">MPH</text>
  `
  const needle=svg.querySelector('#needle'),sweep=svg.querySelector('#sweep')
  const speed=svg.querySelector('#speed'),gear=svg.querySelector('#gear'),ghost=svg.querySelector('#ghost')
  let rev=780,prevRPM=-1,lastSpeed=-1,lastGear=''
  function update(dt,s,range,rpm) {
    map.draw(s)
    rev+=(Math.min(4000,s.engineRPM??rpm)-rev)*(1-Math.exp(-dt*9.5))
    const value=Math.round(rev)
    if(prevRPM!==value){
      needle.setAttribute('transform','rotate('+(start+span*value/4000)+' 110 110)')
      sweep.setAttribute('stroke-dasharray',value+' 4000')
      prevRPM=value
    }
    const indicated=mph(s.speed)
    if(lastSpeed!==indicated){
      ghost.style.display=indicated<10?'':'none'
      speed.textContent=indicated
      svg.setAttribute('aria-label',indicated+' miles per hour')
      lastSpeed=indicated
    }
    const selected=s.gear??(s.wheelSpeed<-.13?-1:range+1)
    const letter=selected<0?'R':String(selected)
    if(letter!==lastGear){gear.textContent=letter;lastGear=letter}
  }
  function pause(value) {
    if(value)map.leave()
    hud.hidden=value
    pauseScreen.hidden=!value
    document.body.classList.toggle('stopped',value)
  }
  return {update,pause,invalidate:map.invalidate}
}
