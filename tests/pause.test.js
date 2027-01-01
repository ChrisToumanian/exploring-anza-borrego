import test from 'node:test'
import assert from 'node:assert/strict'
import {controls,pauseEdge} from '../src/controls.js'

test('pause edges coalesce simultaneous Start and Escape and rearm on release',()=>{
  const edge=pauseEdge()
  assert.equal(edge(false,false),false)
  assert.equal(edge(true,true),true)
  for(let i=0;i<120;i++)assert.equal(edge(true,false),false)
  assert.equal(edge(true,true),true,'Escape still works while Start is held')
  assert.equal(edge(false,false),false)
  assert.equal(edge(true,false),true)
})

test('keyboard repeats and a held gamepad button cannot repeatedly toggle pause',t=>{
  const events=new EventTarget()
  const pad=()=>({connected:true,axes:[0,0,0,0],
    buttons:Array.from({length:16},()=>({value:0,pressed:false}))})
  const driving=pad(),second=pad()
  driving.buttons[7].value=.75
  // Node can supply its own read-only navigator. Restore the original
  // descriptors even when a check fails midway through the input sequence.
  for(const [key,value] of Object.entries({
    window:events,document:{hasFocus:()=>true},navigator:{getGamepads:()=>[null,driving,second]}
  })){
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{
      if(original)Object.defineProperty(globalThis,key,original)
      else delete globalThis[key]
    })
  }
  const read=controls(new EventTarget())
  const poll=()=>read(1/60)
  const escape=repeat=>events.dispatchEvent(Object.assign(new Event('keydown'),{code:'Escape',repeat}))
  escape(false)
  assert.equal(poll().pause,true)
  escape(true)
  assert.equal(poll().pause,false)
  escape(false)
  events.dispatchEvent(new Event('blur'))
  assert.equal(poll().pause,false)
  // Start on the second pad must work even when the first pad is driving.
  second.buttons[9].pressed=true
  const first=poll()
  assert.equal(first.throttle,.75)
  assert.equal(first.pause,true)
  assert.equal(poll().pause,false)
  second.buttons[9].pressed=false
  assert.equal(poll().pause,false)
  second.buttons[9].value=1
  assert.equal(poll().pause,true)
  assert.equal(poll().pause,false)
})
