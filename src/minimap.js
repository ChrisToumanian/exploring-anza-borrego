import {site} from './fold-data.js'
import {destinations} from './destinations.js'
import {playableRings} from './boundary.js'
import parkNames from './park-names.json' with {type:'json'}
import lakeOutline from './cuyamaca-map.json' with {type:'json'}
import {mapPointer,width,height,defaultScale,nextScale} from './map-pointer.js'
import roads from './dirt-paths.js'
import paved from './highways.json' with {type:'json'}

// North up. The projection uses the same number of metres per pixel along both
// axes. The backing store scales with DPR and the CSS aspect ratio stays fixed.
const mx=width/2,my=height/2
const gold='#ffc561', ivory='#fff3db'
const lines={
  goat:['Goat Canyon','Trestle View'],boxcars:['Carrizo Gorge','Boxcars View'],
  dragon:['Galleta Meadows','Serpent'],
  art49:['I Stand Here','Looking Back'],
  mud:['Arroyo Tapiado','Mud Caves'],truckhaven:['Truckhaven 4×4','Training Area'],
  drop:['Borrego Mountain','Drop-Off'],ghost:['Ghost Mountain','Trailhead'],
  box:['Box Canyon','Monument'],palms:['Seventeen','Palms Oasis']
}
const places=[
  ...destinations.map(([id,name,x,z])=>[x,z,lines[id]??[name],true,id]),
  [47253,-21690.8,['West Gas Dome']],
  [36809.1,-26350.1,['Pumpkin Patch']],
  [32945.3,-21561.7,["Devil’s Slide"]],
  [site.x,site.z,['Split Mountain','Anticline']],
  [32356,-893,['Wind Caves','Trailhead']],
  [32910,-633,['Wind Caves']],
  [32060,820,['Elephant Knees']],
  [33084,-4312,['Fish Creek','Campground']],
  [27838,17381,['Carrizo Badlands','Overlook']]
]
// Regional place names from USGS GNIS DomesticNames_CA_Text, transformed
// from NAD83 to UTM 11N and rounded to the nearest metre in world space.
// https://prd-tnm.s3.amazonaws.com/StagedProducts/GeographicNames/DomesticNames/DomesticNames_CA_Text.zip
const terrainNames=[
  [15194,4065,'Agua Caliente Springs'],
  [12068,-12037,'Bighorn Canyon'],
  [5639,-5084,'Blair Valley'],
  [11730,-9002,'Blue Spring'],
  [21751,15576,'Bow Willow Canyon'],
  [978,-2845,'Box Canyon'],
  [15058,3485,'Burro Spring'],
  [22472,-16034,'Cactus Garden'],
  [20093,9214,'Canebrake Canyon'],
  [25654,12749,'Carrizo Valley'],
  [8228,-13802,'Chuckwalla Canyon'],
  [31003,17028,'Coyote Mountains'],
  [21087,-7123,'Dave McCain Spring'],
  [1033,-12926,'Earthquake Valley'],
  [24107,15165,'Egg Mountain',true],
  [30289,-7657,'Elephant Tree Area'],
  [5792,-5516,'Foot and Walker Pass'],
  [19775,-5359,'Hapaha Flat'],
  [21188,-15172,'Harper Canyon'],
  [19431,-9945,'Harper Flat'],
  [22861,12482,'Indian Gorge'],
  [21540,12835,'Indian Valley'],
  [13431,7138,'Inner Pasture'],
  [5735,-16045,'Kenyon Cove'],
  [7173,-4476,'Little Blair Valley'],
  [6642,-16056,'Lizard Canyon'],
  [9351,-12150,'Mine Canyon'],
  [16494,3918,'Moonlight Canyon'],
  [20603,-2039,'Mud Palisades'],
  [19213,14059,'North Fork Indian Valley'],
  [34013,-14895,'Ocotillo Badlands'],
  [23111,7312,'Palm Spring'],
  [15631,-11535,'Pinyon Canyon'],
  [10919,-7241,'Pinyon Mountain Valley'],
  [3679,-15674,'Plum Canyon'],
  [35985,8695,'Red Rock Canyon'],
  [11543,11274,'Red Top',true],
  [12433,-15693,'Round Granite Hill',true],
  [2991,-15798,'Sentenac Canyon'],
  [1955,-13290,'Sentenac Mountain',true],
  [12497,1987,'Smuggler Canyon'],
  [16317,17068,'Sombrero Peak',true],
  [20095,14938,'South Fork Indian Valley'],
  [32185,-2125,'Split Mountain',true],
  [17899,-6485,'Split Rock'],
  [14342,3625,'Mat Kwa’rar Nemaaw'],
  [9072,-16430,'Stag Cove'],
  [17424,-12868,'Sunset Mountain',true],
  [26874,16885,'Sweeney Pass'],
  [21634,12849,'Torote Canyon'],
  [6529,-15298,'West Fork Lizard Canyon'],
  [13863,-4743,'Whale Peak',true],
  [3293,-16619,'Yaqui Flat'],
  [11512,-7705,'Pinyon Mountains'],
  [25132,15301,'Carrizo Canyon'],
  [4983,-11860,'North Pinyon Mountains'],
  [2037,2149,'Cottonwood Canyon'],
  [4147,169,'Mason Valley'],
  [1031,-12631,'San Felipe Valley'],
  [1190,4985,'Sawtooth Range'],
  [4781,5717,'Storm Canyon'],
  [24997,15862,'Sweeney Canyon'],
  [5475,2874,'Troutman Mountain',true],
  [11032,1590,'Vallecito Valley'],
  [11494,-14542,'Mescal Bajada'],
  [7977,-1882,'Ghost Mountain',true],
  [26225,3411,'East Mesa',true],
  [645,6683,'Garnet Peak',true],
  [23060,7336,'Mesquite Oasis'],
  [25483,3247,'Middle Mesa',true],
  [28463,6729,'South Mesa',true],
  [22198,1821,'West Mesa',true],
  [21708,13474,'Mountain Palm Springs'],
  [18387,3028,'Ironwood Canyon'],
  // Centred on the western basin of the July 2025 Sentinel-2 footprint.
  [-10845,52,'Lake Cuyamaca'],
  ...parkNames
]
const {sin,cos,hypot,abs,min,max,round,atan2}=Math
const clamp=(v,a,b)=>min(b,max(a,v))

// Sample a rectangular DEM cache slightly beyond the visible field. Start at
// quarter resolution and upgrade the whole field together after scanning the
// background buffer in small slices. Keep the sample grid fixed in world space.
const padding=56, bufferWidth=width+2*padding, bufferHeight=height+2*padding
function relief(heightAt,metres) {
  let current, pending
  function begin(x,z,step) {
    const surface=document.createElement('canvas')
    const w=surface.width=round(bufferWidth/step)
    const h=surface.height=round(bufferHeight/step)
    const c=surface.getContext('2d')
    return {x:round(x/metres)*metres,z:round(z/metres)*metres,w,h,c,surface,row:0,
      dx:bufferWidth*metres/w,dz:bufferHeight*metres/h,
      pixels:c.createImageData(w,h),rows:Array.from({length:3},()=>new Float32Array(w+2))}
  }
  function fill(tile,count) {
    const {c,x,z,w,h,pixels,rows}=tile
    const scan=(samples,j)=>{
      const north=z+(j+.5-h/2)*tile.dz
      for(let i=0;i<w+2;i++)samples[i]=heightAt(x+(i-.5-w/2)*tile.dx,north)
    }
    if(!tile.row){scan(rows[0],-1);scan(rows[1],0)}
    const stop=min(tile.row+count,h)
    for(;tile.row<stop;tile.row++){
      const j=tile.row,[up,line,down]=rows
      scan(down,j+1)
      for(let i=1,k=j*w*4;i<=w;i++,k+=4){
        const dx=(line[i+1]-line[i-1])/(2*tile.dx),dz=(down[i]-up[i])/(2*tile.dz)
        const slope=dx*dx+dz*dz
        // Northwest illumination with a restrained contour every 25 m.
        const sun=(.55*dx+.65*dz+.52)/Math.sqrt(1+slope)
        const level=abs(line[i]-round(line[i]/25)*25)
        const contour=max(0,1-level/(.08+min(3,tile.dx*.62*Math.sqrt(slope))))
        const light=clamp(42*(sun-.52)+min(13,slope*21)-contour*9,-30,36)
        const p=pixels.data
        p[k]=57+light*.94
        p[k+1]=52+light*1.14
        p[k+2]=47+light*1.30
        p[k+3]=255
      }
      rows.push(rows.shift())
    }
    if(tile.row===h){
      c.putImageData(pixels,0,0)
      current=tile
      pending=null
      return true
    }
    return false
  }
  return (x,z)=>{
    const offset=current?max(abs(x-current.x),abs(z-current.z)):Infinity
    if(offset>(padding-1)*metres){
      fill(begin(x,z,4),Infinity)
      pending=begin(x,z,1)
    }else if(!pending && offset>32*metres)pending=begin(x,z,1)
    const changed=!!pending && fill(pending,9)
    return {current,changed}
  }
}

export function indexRoads() {
  const chunks=[]
  for(const source of [roads,paved])for(const {name,points} of source){
    const path=name==='Carrizo Badlands Overlook'?[[28339.33,17815.37],...points]:points
    const highway=source===paved
    const lengths=[0]
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i], [u,v]=path[i-1]
      lengths.push(lengths[i-1]+hypot(x-u,z-v))
    }
    const route={name,path,lengths,highway}
    for(let start=0;start<path.length-1;start+=24){
      const end=min(start+24,path.length-1)
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
      for(let i=start;i<=end;i++){
        const [x,z]=path[i]
        left=min(left,x);right=max(right,x);top=min(top,z);bottom=max(bottom,z)
      }
      chunks.push({route,start,end,left,right,top,bottom})
    }
  }
  return chunks
}

// Interpolate at an arclength, so label orientation follows a whole stretch
// of a wash instead of the bearing of a single short survey segment.
function at(route,d){
  const {path,lengths}=route
  let lo=0,hi=path.length-1
  while(hi-lo>1){
    const m=(lo+hi)>>1
    if(lengths[m]<d)lo=m
    else hi=m
  }
  const t=clamp((d-lengths[lo])/(lengths[hi]-lengths[lo]||1),0,1)
  return [path[lo][0]+t*(path[hi][0]-path[lo][0]),path[lo][1]+t*(path[hi][1]-path[lo][1])]
}

function segmentDistance(x,y,[a,b,c,d]){
  const u=c-a,v=d-b,t=clamp(((x-a)*u+(y-b)*v)/(u*u+v*v||1),0,1)
  return Math.sqrt((x-a-t*u)**2+(y-b-t*v)**2)
}

// Test the actual road surface in metres. Map scale, a dragged viewport
// and separate roads with the same name must not choose a different trail.
export function vehicleRoute(chunks,x,z){
  let best=Infinity,active=null
  for(const {route,start,end,left,right,top,bottom} of chunks){
    const half=route.highway?3.8:2.8
    if(x<left-half||x>right+half||z<top-half||z>bottom+half)continue
    for(let i=start;i<end;i++){
      const [ax,az]=route.path[i],[bx,bz]=route.path[i+1]
      const d=segmentDistance(x,z,[ax,az,bx,bz])
      if(d<=half&&d<best){active=route;best=d}
    }
  }
  return active
}

function visible(chunks,x,z,metres,active){
  const reachX=(mx+3)*metres,reachZ=(my+3)*metres,found=new Map()
  for(const {route,start,end,left,right,top,bottom} of chunks){
    if(x+reachX<left||x-reachX>right||z+reachZ<top||z-reachZ>bottom)continue
    for(let i=start;i<end;i++){
      const [ax,az]=route.path[i],[bx,bz]=route.path[i+1]
      if(max(ax,bx)<x-reachX||min(ax,bx)>x+reachX||max(az,bz)<z-reachZ||min(az,bz)>z+reachZ)continue
      let entry=found.get(route)
      if(!entry){
        entry={route,lines:[],near:Infinity,first:i,last:i}
        found.set(route,entry)
      }
      const line=[mx+(ax-x)/metres,my+(az-z)/metres,mx+(bx-x)/metres,my+(bz-z)/metres]
      entry.near=min(entry.near,segmentDistance(mx,my,line))
      entry.lines.push(line)
      entry.last=i+1
    }
  }
  return [...found.values()].sort((a,b)=>Number(b.route===active)-Number(a.route===active)||a.near-b.near)
}

function ink(c,text,x,y,fill=ivory) {
  c.strokeStyle='#292521'
  c.lineWidth=3.2
  c.strokeText(text,x,y)
  c.fillStyle=fill
  c.fillText(text,x,y)
}

function routeName(name){
  if(name==='Great Southern Overland Stage Route')return 'S2 · Great Southern Overland'
  return name.replace(/ Road$/,' Rd').replace(/ Street$/,' St').replace('State Route 78','SR 78')
    .replace(' Mountain',' Mtn').replace('Elephant Tree Nature Trail Rd','Elephant Tree Trl')
    .replace(/^North /,'N ').replace(/^South /,'S ')
}

function captions(c,routes,x,z,previous,scale,metres,vehicleX,vehicleY,active) {
  const blocked=[[vehicleX,vehicleY,15],[width-17,20,16]]
  const occupied=([a,b,r])=>a-r<4||b-r<4||a+r>width-4||b+r>height-4||
    blocked.some(([u,v,d])=>(u-a)**2+(v-b)**2<(r+d)**2)
  const points=(x,y,a,w,r=7*scale)=>{
    const n=max(1,Math.ceil(w/9)),ux=cos(a)*w,uy=sin(a)*w
    return Array.from({length:n+1},(_,i)=>[x+ux*(i/n-.5),y+uy*(i/n-.5),r])
  }
  const setFont=(size,bold=true)=>{
    c.font=(bold?'bold ':'')+(size*scale)+'px Arial, sans-serif'
  }
  const names=new Set(),overview=metres>=100
  callouts(true)
  for(const {route,first,last,lines} of routes){
    if(names.size>=(overview?3:5))break
    if(names.has(route.name))continue
    const primary=route===active
    const title=overview&&route.name==='Great Southern Overland Stage Route'?'S2':routeName(route.name)
    setFont(primary?12.5:11.4)
    const w=c.measureText(title).width
    const half=w*.5*metres
    const len=route.lengths.at(-1)
    if(metres>=40&&len<half*2)continue
    const start=max(0,route.lengths[first]-half)
    const end=min(len,route.lengths[last]+half)
    const spacing=12*metres
    const firstMark=end-start<spacing?(start+end)*.5:Math.ceil(start/spacing)*spacing
    const stayed=previous.get(route)
    let best=null
    for(let d=firstMark;d<=end;d+=spacing){
      const [px,pz]=at(route,d)
      const pxMap=mx+(px-x)/metres,pzMap=my+(pz-z)/metres
      if(pxMap<0||pzMap<0||pxMap>width||pzMap>height)continue
      const [a,b]=at(route,d-half),[u,v]=at(route,d+half)
      const angle=u>=a?atan2(v-b,u-a):atan2(b-v,a-u)
      const bend=1-min(1,hypot(u-a,v-b)/(2*half))
      for(const dir of primary?[-11,11,-25,25]:[-11,11]){
        const tx=pxMap-dir*scale*sin(angle),ty=pzMap+dir*scale*cos(angle)
        const score=hypot(tx-mx,ty-my)+bend*210+
          (dir>0?2:0)+(abs(dir)>11?31:0)-(stayed?.d===d&&stayed.dir===dir?19:0)
        if(best&&score>=best.score)continue
        const bubbles=points(tx,ty,angle,w-6)
        if(bubbles.some(occupied))continue
        let clearance=11
        for(const [cx,cy] of bubbles)for(const line of lines)
          clearance=min(clearance,segmentDistance(cx,cy,line))
        const cost=score+max(0,8-clearance)*8
        if(!best||cost<best.score)best={d,dir,tx,ty,angle,bubbles,score:cost}
      }
    }
    if(!best)continue
    c.save()
    c.translate(best.tx,best.ty)
    c.rotate(best.angle)
    ink(c,title,0,0,primary?'#ffdc94':ivory)
    c.restore()
    previous.set(route,best)
    names.add(route.name)
    blocked.push(...best.bubbles)
  }

  callouts(false)
  function callouts(priority){
  setFont(priority?11.9:11.4)
    for(const [px,pz,lines,featured=false,id] of places){
    if(priority!==featured)continue
      if(metres>=8&&id?.startsWith('art'))continue
      if(metres>=16&&(id==='chasm'||id==='careys'))continue
      const caption=id==='mud'&&metres<16?['Plunge Pool Cave']:lines
    // The four Fish Creek landmarks are only a few pixels apart at
    // regional scale. Keep one callout for the cluster until zoomed in.
    if(metres>=40&&['Fish Creek','Wind Caves','Elephant Knees'].includes(lines[0]))continue
    const sx=mx+(px-x)/metres,sy=my+(pz-z)/metres
    if(sx<5||sy<5||sx>width-5||sy>height-5)continue
    const near=hypot(vehicleX-sx,vehicleY-sy)
    if(!priority&&overview&&near<14)continue
      const w=max(...caption.map(str=>c.measureText(str).width))
    const offset=w*.5+21, spacing=6.2*scale
    let place
    for(const [ox,oy] of [[offset,-6],[-offset,-6],[offset+20,-6],[-offset-20,-6],[offset,16],[-offset,16],[0,-31],[0,31]]){
      const lx=clamp(sx+ox,w*.5+12,width-w*.5-12),ly=clamp(sy+oy,22,height-22)
        const bubbles=(caption[1]?[-spacing,spacing]:[0]).flatMap(d=>points(lx,ly+d,0,w-6))
      if(bubbles.some(occupied)||hypot(lx-sx,ly-sy)<19)continue
      const onTrail=!overview&&routes.some(({lines})=>bubbles.some(([a,b])=>lines.some(line=>segmentDistance(a,b,line)<7)))
      if(!place||!onTrail)place={lx,ly,bubbles}
      if(!onTrail)break
    }
    if(place){
      const {lx,ly,bubbles}=place
      const ax=clamp(sx,lx-w*.5,lx+w*.5), ay=clamp(sy,ly-10,ly+10)
      c.beginPath()
      c.moveTo(sx,sy)
      c.lineTo(ax,ay)
      c.strokeStyle=priority?'#ffcc79cb':'#e6d8b8ad'
      c.lineWidth=1
      c.stroke()
        ink(c,caption[0],lx,ly-(caption[1]?spacing:0),priority?'#ffda91':ivory)
        if(caption[1])ink(c,caption[1],lx,ly+spacing,'#e6d9c0')
      blocked.push(...bubbles,[sx,sy,5])
    }
    if(near>14&&(place||priority)){
      c.beginPath()
      if(priority){
        c.moveTo(sx,sy-5)
        c.lineTo(sx+4,sy)
        c.lineTo(sx,sy+5)
        c.lineTo(sx-4,sy)
        c.closePath()
      }else c.arc(sx,sy,3.2,0,Math.PI*2)
      c.fillStyle=priority?gold:ivory
      c.fill()
      c.strokeStyle='#27201d'
      c.lineWidth=1.6
      c.stroke()
    }
  }
  }

  // A smaller, quieter label distinguishes the surrounding terrain from
  // travel routes. A triangle marks surveyed summits at their true location.
  setFont(11.3,false)
  let remaining=metres>=250?0:overview?2:metres>=40?4:10
  for(const [px,pz,name,summit] of terrainNames){
    if(!remaining)break
    const sx=mx+(px-x)/metres,sy=my+(pz-z)/metres
    if(sx<8||sy<8||sx>width-8||sy>height-8||names.has(name))continue
    if(occupied([sx,sy,4]))continue
    const w=c.measureText(name).width
    const offset=.5*w+9
    for(const [ox,oy] of (summit?[[-offset,0],[offset,0],[0,-14],[0,14]]:[[0,0],[0,-12],[0,12]])){
      const bubbles=points(sx+ox,sy+oy,0,w-6)
      if(bubbles.some(occupied))continue
      remaining--
      if(summit){
        c.beginPath()
        c.moveTo(sx,sy-4)
        c.lineTo(sx+4,sy+3)
        c.lineTo(sx-4,sy+3)
        c.closePath()
        c.strokeStyle='#28241f'
        c.lineWidth=2
        c.stroke()
        c.fillStyle='#ded2bb'
        c.fill()
      }
      ink(c,name,sx+ox,sy+oy,'#e0d4c1')
      blocked.push(...bubbles,[sx,sy,5])
      break
    }
  }
}

function north(c){
  c.save()
  c.translate(width-17,21)
  c.font='bold 10px Arial, sans-serif'
  ink(c,'N',0,-9)
  c.beginPath()
  c.moveTo(0,-2)
  c.lineTo(4.3,10)
  c.lineTo(0,7)
  c.lineTo(-4.3,10)
  c.closePath()
  c.strokeStyle='#28241f'
  c.lineWidth=2
  c.stroke()
  c.fillStyle=ivory
  c.fill()
  c.restore()
}

// Shade the excluded land even when zoomed far enough out to see the
// entire park. The same world polygon constrains steering and map clicks.
function mapBoundary(){
  const outline=new Path2D()
  for(const ring of playableRings){
    const part=new Path2D()
    for(const [x,z] of ring)part.lineTo(x,z)
    part.closePath()
    outline.addPath(part)
  }
  return (c,x,z,metres)=>{
    const edge=new Path2D()
    edge.addPath(outline,new DOMMatrix([1/metres,0,0,1/metres,mx-x/metres,my-z/metres]))
    const outside=new Path2D(edge)
    outside.rect(0,0,width,height)
    c.fillStyle='#1813169e'
    c.fill(outside,'evenodd')
    c.lineWidth=1.25
    c.strokeStyle='#ffcc87ed'
    c.stroke(edge)
  }
}

export function createTrailMap(canvas,heightAt,travel){
  const c=canvas.getContext('2d')
  const arrow=canvas.parentElement.querySelector('#trail-heading')
  const chunks=indexRoads(), previous=new Map(),limit=mapBoundary()
  let metres=defaultScale,shade=relief(heightAt,metres)
  let lastX=Infinity,lastZ=Infinity,lastA=Infinity,lastDX,lastDY,lastRoute
  function refresh(){
    lastX=Infinity
    previous.clear()
    shade=relief(heightAt,metres)
  }
  const pointer=mapPointer(canvas,direction=>{
    const next=nextScale(metres,direction)
    if(metres===next)return
    metres=next
    refresh()
  },travel)
  function draw(vehicle){
    const focus=pointer.center(vehicle)
    const {x,z}=focus
    const cssWidth=canvas.clientWidth||width
    const cssHeight=canvas.clientHeight||cssWidth*height/width
    const ratio=globalThis.devicePixelRatio||1
    const w=round(cssWidth*ratio),h=round(cssHeight*ratio)
    const resize=canvas.width!==w||canvas.height!==h
    const {current,changed}=shade(x,z)
    const active=vehicleRoute(chunks,vehicle.x,vehicle.z)
    const redraw=resize||changed||active!==lastRoute||abs(x-lastX)+abs(z-lastZ)>=.15*metres
    // The marker moves independently while panned, including when the
    // underlying roads and relief are completely stationary.
    const dx=focus===vehicle?0:(vehicle.x-(redraw?x:lastX))/metres
    const dy=focus===vehicle?0:(vehicle.z-(redraw?z:lastZ))/metres
    const markerMoved=dx!==lastDX||dy!==lastDY
    if(resize||abs(vehicle.heading-lastA)>.002||markerMoved){
      lastA=vehicle.heading;lastDX=dx;lastDY=dy
      arrow.toggleAttribute('hidden',abs(dx)>mx-12||abs(dy)>my-12)
      arrow.style.transform='translate('+dx*cssWidth/width+'px,'+dy*cssHeight/height+'px) rotate('+lastA+'rad)'
    }
    if(!redraw){
      if(markerMoved)pointer.painted(lastX,lastZ,metres,vehicle)
      return
    }
    lastX=x;lastZ=z;lastRoute=active
    if(resize){canvas.width=w;canvas.height=h}
    c.setTransform(w/width,0,0,h/height,0,0)
    // Keep fine labels readable over sunlit sand while letting the road show through.
    c.clearRect(0,0,width,height)
    c.globalAlpha=.54
    c.drawImage(current.surface,(current.x-x)/metres-padding,(current.z-z)/metres-padding,bufferWidth,bufferHeight)
    c.globalAlpha=.91
    if(metres<=100&&abs(x+10845)<mx*metres+600&&abs(z-52)<my*metres+600){
      c.beginPath()
      for(const [px,pz] of lakeOutline)c.lineTo(mx+(px-x)/metres,my+(pz-z)/metres)
      c.closePath()
      c.fillStyle='#6295aea6'
      c.fill()
    }
    const routes=visible(chunks,x,z,metres,active)
    const weight=clamp((12/metres)**.34,.4,1)
    c.textAlign='center'
    c.textBaseline='middle'
    c.lineJoin=c.lineCap='round'
    for(let i=routes.length-1;i>=0;i--){
      const {lines,route}=routes[i]
      const selected=route===active
      c.beginPath()
      let prevX,prevY
      for(const [a,b,u,v] of lines){
        if(a!==prevX||b!==prevY)c.moveTo(a,b)
        c.lineTo(u,v)
        prevX=u;prevY=v
      }
      const lineWidth=(route.highway?3.4:2.2)+(selected ? .75 : 0)
      c.strokeStyle='#231e1ad9'
      c.lineWidth=(lineWidth+2.4)*weight
      c.stroke()
      c.strokeStyle=selected?gold:ivory
      c.lineWidth=lineWidth*weight
      c.stroke()
    }
    limit(c,x,z,metres)
    captions(c,routes,x,z,previous,clamp(width/cssWidth,1,1.14),metres,mx+dx,my+dy,active)
    north(c)
    pointer.painted(x,z,metres,vehicle)
  }
  return {draw,invalidate(){pointer.reset();refresh()},leave:pointer.leave}
}
