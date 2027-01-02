import {useEffect,useRef,useState} from 'react'
import {ChevronLeft,ChevronRight} from 'lucide-react'
import './shelf.css'

// The position identifies the corresponding WebP thumbnail in public/books.
export const catalog=[
 ['Pessoas normais','Sally Rooney'],['O peso do pássaro morto','Aline Bei'],
 ['Imagens estranhas','Uketsu'],['Coroa da meia-noite','Sarah J. Maas'],
 ['Herdeira do fogo','Sarah J. Maas'],['Tempestade de ônix','Rebecca Yarros'],
 ['A lâmina da assassina','Sarah J. Maas'],['As mil partes do meu coração','Colleen Hoover'],
 ['Conto de fadas','Stephen King']
]
export const bookList=catalog.map(([title,author])=>'• '+title+' — '+author)
export function shelfData(description:string){
 const lines=description.split(/\r?\n/)
 const ids=lines.map(line=>bookList.indexOf(line.trim())).filter(i=>i>=0)
 if(!ids.length)return null
 const intro=lines.findIndex(line=>bookList.includes(line.trim()))
 const before=lines.slice(0,intro).filter(line=>line.trim()!=='Na minha lista de leitura').join('\n').trim()
 const after=lines.slice(intro).filter(line=>!bookList.includes(line.trim())).join('\n').trim()
 return {ids,before,after}
}

export function Shelf({ids,before,after}:NonNullable<ReturnType<typeof shelfData>>){
 const rail=useRef<HTMLUListElement>(null)
 const [range,setRange]=useState({first:1,last:1})
 useEffect(()=>{
  const el=rail.current!
  function update(){
   const rect=el.getBoundingClientRect()
   const visible=Array.from(el.children).map((child,i)=>{
    const box=child.getBoundingClientRect()
    return box.left>=rect.left-1&&box.right<=rect.right+1?i+1:0
   }).filter(Boolean)
   if(visible.length)setRange({first:visible[0],last:visible[visible.length-1]})
  }
  const observer=new ResizeObserver(update)
  observer.observe(el);el.addEventListener('scroll',update);update()
  return()=>{observer.disconnect();el.removeEventListener('scroll',update)}
 },[ids.length])
 function move(dir:number){
  const el=rail.current!
  const step=el.children[1]?.getBoundingClientRect().left-el.children[0].getBoundingClientRect().left
  el.scrollBy({left:dir*step,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 }
 return <section className="shelf" aria-label="Minha estante" aria-roledescription="carrossel">
  <div className="shelf-head"><h3>Minha estante</h3><div className="shelf-controls">
   <small aria-live="polite">{range.first}{range.last!==range.first?'–'+range.last:''} de {ids.length}</small>
   <button aria-label="Livro anterior" disabled={range.first===1} onClick={()=>move(-1)}><ChevronLeft size={20}/></button>
   <button aria-label="Próximo livro" disabled={range.last===ids.length} onClick={()=>move(1)}><ChevronRight size={20}/></button>
  </div></div>
  {before&&<p>{before}</p>}
  <ul ref={rail} tabIndex={0} aria-label="Livros sugeridos" onKeyDown={e=>{
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();move(e.key==='ArrowRight'?1:-1)}
  }}>
   {ids.map((id,i)=>{const [title,author]=catalog[id];return <li key={i}>
    <img loading="lazy" decoding="async" alt="" src={import.meta.env.BASE_URL+'books/'+id+'.webp'}/>
    <b>{title}</b><small>{author}</small>
   </li>})}
  </ul>
  {after&&<p>{after}</p>}
 </section>
}
