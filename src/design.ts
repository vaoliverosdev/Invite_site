import type {CSSProperties} from 'react'
export const fonts={
 classic:'Georgia, serif', modern:'system-ui, sans-serif',
 book:'"Palatino Linotype", Palatino, "Times New Roman", serif',
 type:'"Courier New", monospace'
}
export type Design={background:string;accent:string;font:keyof typeof fonts;photos:string[]}
export const palettes={
 midnight:['#111d28','#e1cea4'],garden:['#23392e','#e0d4a6'],paper:['#e9dfce','#765536']
}
function light(color:string){
 const [r,g,b]=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
 return r*.2126+g*.7152+b*.0722
}
export function appearance(d?:Design|null){
 if(!d)return undefined
 const {background:bg,accent}=d
 const ink=light(bg)>.179?'#000':'#fff'
 const ratio=(light(bg)+.05)/(light(accent)+.05)
 return {'--night':bg,'--night-deep':bg,'--surface':bg,'--ink':ink,'--muted':ink,
 '--accent':Math.max(ratio,1/ratio)>=4.5?accent:ink,'--on-accent':light(accent)>.179?'#000':'#fff',
 '--button':accent,'--line':'color-mix(in srgb,'+ink+' 38%,'+bg+')','--serif':fonts[d.font]} as CSSProperties
}
export async function compress(file:File){
 if(file.size>12*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Use JPG, PNG ou WebP de até 12 MB.')
 const image=await createImageBitmap(file)
 try{
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')!
  for(const size of [1200,960,720,480,320]){
   const scale=Math.min(1,size/Math.max(image.width,image.height))
   canvas.width=Math.max(1,Math.round(image.width*scale))
   canvas.height=Math.max(1,Math.round(image.height*scale))
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.drawImage(image,0,0,canvas.width,canvas.height)
   const photo=canvas.toDataURL('image/jpeg',.8)
   if(photo.length<=180000)return photo
  }
  throw Error('Não foi possível reduzir a foto.')
 }finally{image.close()}
}
