// Combine normal XY + scan luminance in one sample. Avoid chroma subsampling.
import sharp from 'sharp'
import {mkdir} from 'node:fs/promises'
await mkdir('public/materials',{recursive:true})
for (const name of ['gravelly_sand','dry_ground_rocks','quarry_wall_02']){
  const {data:n,info}=await sharp('.cache/'+name+'_nor_gl_2k.jpg').removeAlpha().raw().toBuffer({resolveWithObject:true})
  const d=await sharp('.cache/'+name+'_diff_2k.jpg').greyscale().raw().toBuffer()
  const mean=d.reduce((a,b)=>a+b,0)/d.length
  for(let i=0;i<d.length;i++) n[i*3+2]=Math.min(255,d[i]*125/mean)
  await sharp(n,{raw:info}).jpeg({quality:92,chromaSubsampling:'4:4:4'}).toFile('public/materials/'+name+'.jpg')
}
