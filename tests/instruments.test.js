import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {powertrain} from '../src/powertrain.js'

// Exercise the real dial and speed conversion without Vite, CSS or a map canvas.
const file=new URL('../src/instruments.js',import.meta.url)
const source=readFileSync(file,'utf8')
  .replace("import './instruments.css'",'')
  .replace("import {createTrailMap} from './minimap.js'","const createTrailMap=()=>({draw(){},leave(){}})")
  .replace('./powertrain.js',new URL('./powertrain.js',file).href)
const {createInstruments}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))

function dial(t){
  const elements={}
  function element(id){
    return elements[id]??={
      hidden:true,attrs:{},style:{},handlers:{},
      setAttribute(key,value){this.attrs[key]=String(value)},
      addEventListener(type,listener){this.handlers[type]=listener},
      querySelector(selector){return element(selector.slice(1))}
    }
  }
  globalThis.document={getElementById:element,body:{classList:{toggle(){}}}}
  t.after(()=>{delete globalThis.document})
  const state={gear:1,speed:0,engineRPM:720,overturned:false}
  let requests=0
  const gauge=createInstruments(()=>0,null,()=>requests++)
  function update(changes){gauge.update(1/60,Object.assign(state,changes),0,720)}
  return {state,update,element,requests:()=>requests,pause:gauge.pause}
}

test('the dial follows automatic and manual gear changes even at constant speed',t=>{
  const {element,update}=dial(t)
  const gear=element('gear'),svg=element('tachometer')
  update({gear:3,speed:10})
  assert.match(svg.innerHTML,/id="four-wheel-drive"/)
  assert.equal(gear.textContent,'3')
  assert.equal(element('speed').textContent,22)
  update({manual:true})
  assert.equal(gear.textContent,'M3')
  assert.match(svg.attrs['aria-label'],/22 miles per hour, manual gear 3, high range, four-wheel drive/)
  update({gear:-1,speed:-1})
  assert.equal(gear.textContent,'R')
  update({gear:1})
  assert.equal(gear.textContent,'M1')
  update({manual:false})
  assert.equal(gear.textContent,'1')
  update({gear:0})
  assert.equal(gear.textContent,'N')
})

test('the range button reflects confirmed changes and preserves the readout on rejection',t=>{
  const {state,element,requests,update}=dial(t)
  const transmission=powertrain(state,.392)
  const button=element('drive-range'),svg=element('tachometer')
  update({speed:15})
  assert.equal(button.disabled,false)
  button.handlers.click()
  assert.equal(requests(),1)
  assert.match(transmission.select({toggleRange:true}),/5 mph/)
  update({})
  assert.match(svg.attrs['aria-label'],/high range/)
  update({speed:0})
  transmission.select({manual:true,shiftUp:true})
  transmission.select({toggleRange:true})
  update({})
  assert.equal(button.attrs['aria-pressed'],'true')
  assert.match(svg.attrs['aria-label'],/manual gear 2, low range/)
  button.handlers.click()
  assert.equal(button.attrs['aria-pressed'],'true')
  transmission.select({toggleRange:true})
  update({})
  assert.equal(button.attrs['aria-pressed'],'false')
  assert.equal(requests(),2)
})

test('RPM, rollover warning and pause respond while the readout stays unchanged',t=>{
  const {element,update,pause}=dial(t)
  update({})
  const needle=element('needle'),previous=needle.attrs.transform
  update({engineRPM:3200,overturned:true})
  assert.notEqual(needle.attrs.transform,previous)
  assert.equal(element('overturned').hidden,false)
  pause(true)
  assert.equal(element('instruments').hidden,true)
  pause(false)
  assert.equal(element('instruments').hidden,false)
  update({overturned:false})
  assert.equal(element('overturned').hidden,true)
})

test('tachometer distinguishes the rated speed, upshift point and governor',t=>{
  const {element,update}=dial(t)
  assert.match(element('tachometer').innerHTML,/pathLength="5000"/)
  for(const rpm of [720,4000,4120,4400,4483,4500]){
    for(let i=0;i<60;i++)update({engineRPM:rpm})
    assert.equal(element('sweep').attrs['stroke-dasharray'],rpm+' 5000')
    const angle=Number(element('needle').attrs.transform.match(/rotate\(([\d.]+)/)[1])
    assert.ok(Math.abs(angle-(150+240*rpm/5000))<.001)
  }
})
