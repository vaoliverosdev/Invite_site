import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,Check,ImagePlus,Trash2} from 'lucide-react'
import type {EventData} from './model'
import {appearance,compress,palettes,type Design} from './design'
import {Cover,EventDetails} from './invitation/InvitationView'
import './design.css'

export function DesignEditor({event,busy,save,onDirtyChange}:{event:EventData;busy:boolean;onDirtyChange:(dirty:boolean)=>void;save:(value:Design|null)=>Promise<void>}){
 const [background,accent]=palettes[event.theme]
 const defaults:Design={background,accent,font:'classic',photos:[]}
 const [design,set]=useState<Design|null>(event.design??null)
 const [loading,load]=useState(false),[error,warn]=useState(''),[letter,showLetter]=useState(false)
 const heading=useRef<HTMLHeadingElement>(null)
 const d=design??defaults
 const patch=(change:Partial<Design>)=>set({...d,...change})
 const draft={...event,design}
 const dirty=JSON.stringify(design)!==JSON.stringify(event.design??null)
 useEffect(()=>{onDirtyChange(dirty);return()=>onDirtyChange(false)},[dirty,onDirtyChange])
 useEffect(()=>{if(!dirty)return;const warnBeforeClose=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warnBeforeClose);return()=>window.removeEventListener('beforeunload',warnBeforeClose)},[dirty])
 async function add(files:File[]){
  if(!files.length)return
  if(files.length+d.photos.length>3){warn('Escolha até três fotos ao todo.');return}
  load(true);warn('')
  try{
   const photos=[...d.photos]
   for(const file of files)photos.push(await compress(file))
   patch({photos});showLetter(d.photos.length>0)
  }catch(e){warn(e instanceof Error && e.name==='Error'?e.message:'Não foi possível abrir a imagem. Tente outra foto.')}
  finally{load(false)}
 }
 return <div className="studio">
  <fieldset className="panel tools" disabled={busy||loading||event.status==='archived'}>
   <h2>Personalizar convite</h2>
   <p>Veja a prévia enquanto edita. As mudanças só aparecem para os convidados depois de salvar.</p>{dirty&&<p className="dirty-design" role="status">Personalização alterada · salve para aplicar.</p>}
   <div className="colors">{(['background','accent'] as const).map(key=><label key={key}>{key==='background'?'Fundo':'Destaque'}<input type="color" value={d[key]} onChange={e=>patch({[key]:e.target.value})}/></label>)}</div>
   <small>Se faltar contraste, o texto muda para branco ou preto.</small>
   <label>Fonte dos títulos<select value={d.font} onChange={e=>patch({font:e.target.value as Design['font']})}>
    <option value="classic">Clássica</option><option value="modern">Moderna</option><option value="book">Literária</option><option value="type">Máquina de escrever</option>
   </select></label>
   <h3>Fotos · {d.photos.length}/3</h3>
   <small>A primeira vai na capa. As outras aparecem na carta. JPG, PNG ou WebP de até 12 MB cada.</small>
   {d.photos.map((photo,i)=><div key={i} className="photo-row"><img src={photo} alt=""/><button onClick={()=>showLetter(i!==0)}>{i===0?'Ver capa':'Ver carta'}</button>
    {i>0&&<button onClick={()=>{patch({photos:[photo,...d.photos.filter((_,j)=>i!==j)]});showLetter(false)}}>Usar na capa</button>}
    <button aria-label={'Remover foto '+(i+1)} onClick={()=>patch({photos:d.photos.filter((_,j)=>j!==i)})}><Trash2 size={18}/></button></div>)}
   {d.photos.length<3&&<label className="outline file-pick"><ImagePlus size={18}/>{loading?'Preparando…':'Adicionar fotos'}<input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={e=>{void add(Array.from(e.target.files??[]));e.target.value=''}}/></label>}
   {error&&<p role="alert" className="error-text">{error}</p>}
   <button className="primary" onClick={()=>save(design)}><Check size={17}/>{busy?'Salvando…':'Salvar personalização'}</button>
   <button className="outline" onClick={()=>{set(null);warn('')}}><ArrowLeft size={15}/> Restaurar tema e retirar fotos</button>
  </fieldset>
  <div className="live">
   <nav aria-label="Prévia ao vivo">{['Capa','Carta'].map((name,i)=><button key={name} aria-pressed={letter===!!i} onClick={()=>showLetter(!!i)}>{name}</button>)}</nav>
   <div className={'invitation chapter-invitation theme-'+event.theme} style={appearance(design)}>
    {letter?<EventDetails event={draft} preview/>:<Cover event={draft} guest="Seu convidado" headingRef={heading}/>}
   </div>
  </div>
 </div>
}
