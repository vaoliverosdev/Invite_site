import {Shelf,shelfData} from './Shelf'
import {appearance} from '../design'
import {useEffect, useRef, useState} from 'react'
import {ArrowDown, ArrowLeft, ArrowRight, CalendarDays, Check, ExternalLink, Eye, Gift as GiftIcon, Heart, Info, MapPin, MessageCircle, X} from 'lucide-react'
import {guestAction,invalidInvite} from '../api'
import {brl, calendar, googleCalendarUrl, formatDate, safeUrl, type Invitation, type Status} from '../model'
import {coverDate, romanAge} from './presentation'

type Event = Invitation['event']
type Props = {initial: Invitation; token?: string; preview?: boolean; isDemo?: boolean; onExitPreview?: ()=>void; previewStart?: string; onUnavailable?: (message:string)=>void}
type Act = (action: string, payload?: Record<string, unknown>) => Promise<void>

function Constellation() {
  const stars = [[11,20],[84,18],[5,73],[92,81],[27,12],[74,75],[20,88],[64,11],[87,49],[34,77],[12,48],[75,91]]
  const nodes = [[50,13],[50,38],[50,66],[44,85],[22,49],[78,25]]
  const links = [[0,1],[1,2],[2,3],[1,4],[1,5]]
  return <div className="constellation" aria-hidden="true">
    {stars.map(([x,y],i)=><i className="distant-star" key={i} style={{left:x+'%',top:y+'%',opacity:.35+(i%3)*.22}}/>)}
    {links.map(([a,b])=>{
      const [x,y]=nodes[a], [xx,yy]=nodes[b]
      return <i className="star-link" key={a+'-'+b} style={{left:x+'%',top:y+'%',width:Math.hypot(xx-x,yy-y)+'%',transform:'rotate('+Math.atan2(yy-y,xx-x)*180/Math.PI+'deg)'}}/>
    })}
    {nodes.map(([x,y],i)=><i className={'star-node '+(i===1?'anchor-star':'')} key={i} style={{left:x+'%',top:y+'%'}}/>)}
  </div>
}

function Envelope({event, guest, opening, onOpen, onSkip}: {event: Event; guest: string; opening: boolean; onOpen: ()=>void; onSkip: ()=>void}) {
  const numeral = romanAge(event.age)
  return <section className="chapter-intro" aria-label="Abertura do convite">
    <div className="intro-copy">
      <p className="chapter-kicker">Um convite de {event.host_name}</p>
      <h1>{event.title}</h1>
      <div className="fine-rule"/>
      <p className="intro-address">Para <strong>{guest}</strong>,<br/>com carinho.</p>
      <button className="primary chapter-button" onClick={onOpen} disabled={opening}>{opening?'Abrindo…':'Abrir meu convite'} <ArrowRight size={18}/></button>
      <button className="skip-ceremony" onClick={onSkip}>Pular abertura <ArrowDown size={14}/></button>
    </div>
    <div className={'envelope-scene '+(opening?'is-opening':'')}>
      <Constellation/>
      <button className="envelope-trigger" onClick={onOpen} disabled={opening} aria-label="Abrir envelope">
        <span className="envelope-back"/>
        <span className="envelope-letter"><span className="letter-border"/><small>{event.host_name}</small><span className="letter-numeral">{numeral??'✦'}</span><span className="letter-sign">Com carinho</span></span>
        <span className="envelope-front"/>
        <span className="envelope-flap"/>
        <span className="wax-seal"><span>{event.host_name.trim().charAt(0).toUpperCase()||'✦'}</span></span>
      </button>
      <span className="envelope-hint" aria-hidden="true">{opening?'':'Toque no lacre para abrir'}</span>
    </div>
  </section>
}

function scrollTo(id: string) {
  const section = document.getElementById(id)
  if (!section) return
  section.focus({preventScroll:true})
  section.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})
}

export function Cover({event, guest, headingRef, hasGifts=false, showMessage=false}: {event:Event;guest:string;headingRef:React.RefObject<HTMLHeadingElement|null>;hasGifts?:boolean;showMessage?:boolean}) {
  const numeral=romanAge(event.age)
  const duplicateTitle=numeral && event.title.trim().toLowerCase()===('capítulo '+numeral).toLowerCase()
  return <section className="chapter-cover">
    <div className="cover-art">
      <Constellation/>
      <div className="cover-frame"/>
      <div className="cover-type">
        {event.design?.photos[0]&&<img className="portrait" src={event.design.photos[0]} alt="Foto de capa"/>}
        {numeral?<><span className="chapter-kicker">Capítulo</span><span className={'cover-numeral '+(numeral.length>5?'long-numeral':'')}>{numeral}</span></>:<span className="cover-numeral">{event.age===0?'0':'✦'}</span>}
        <div className="fine-rule"/>
        <h1 ref={headingRef} tabIndex={-1}>{event.host_name}</h1>
        {!duplicateTitle&&<p className="cover-event-title">{event.title}</p>}
        <p className="cover-date">{coverDate(event.start_at,event.timezone)}</p>
      </div>
    </div>
    <div className="cover-copy">
      <p className="chapter-kicker">Você está convidado</p>
      <h2>Que bom ter<br/>você aqui.</h2>
      <p className="cover-personal">Este convite é para <strong>{guest}</strong>.</p>
      <button className="primary chapter-button" onClick={()=>scrollTo('confirmacao')}>Confirmar presença <ArrowRight size={18}/></button>
      <button className="skip-ceremony" onClick={()=>scrollTo('detalhes')}>Conhecer os detalhes <ArrowDown size={15}/></button>
      {(hasGifts||showMessage)&&<nav className="chapter-shortcuts" aria-label="Outras seções do convite">
        {hasGifts&&<button className="outline" onClick={()=>scrollTo('presentes')}><GiftIcon size={17}/> Sugestões de presentes</button>}
        {showMessage&&<button className="outline" onClick={()=>scrollTo('recado')}><MessageCircle size={17}/> Deixar um recado</button>}
      </nav>}
    </div>
  </section>
}

function Countdown({date}:{date:string|null}) {
  const [now,setNow]=useState(Date.now())
  useEffect(()=>{if(!date)return;const i=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(i)},[date])
  if(!date||!Number.isFinite(new Date(date).getTime())||new Date(date).getTime()<=now)return null
  const s=Math.floor((new Date(date).getTime()-now)/1000)
  return <div className="chapter-countdown" aria-label="Contagem regressiva">
    {[[Math.floor(s/86400),'dias'],[Math.floor(s/3600)%24,'horas'],[Math.floor(s/60)%60,'min'],[s%60,'seg']].map(([n,l])=><div key={l}><strong>{String(n).padStart(2,'0')}</strong><small>{l}</small></div>)}
  </div>
}

export function EventDetails({event,preview=false}:{event:Event;preview?:boolean}) {
  const calendarUrl=googleCalendarUrl(event)
  return <section id="detalhes" tabIndex={-1} className="chapter-details chapter-section">
    <div className="chapter-letter">
      <span className="chapter-kicker">Uma carta para você</span>
      <h2>Vamos criar<br/>uma memória.</h2>
      <p>{event.description}</p>
      <div className="memory-strip">{event.design?.photos.slice(1).map((photo,i)=><img key={i} src={photo} alt={'Recordação '+(i+1)}/>)}</div>
      <div className="letter-signature">Com carinho,<br/><em>{event.host_name}</em></div>
    </div>
    <div className="chapter-logistics">
      <h2>Nosso encontro</h2>
      <div className="chapter-detail"><CalendarDays size={23}/><div><small>Quando</small><strong>{formatDate(event.start_at,event.timezone)}</strong></div></div>
      <div className="chapter-detail"><MapPin size={23}/><div><small>Onde</small><strong>{event.venue||'A definir'}</strong>{safeUrl(event.map_url)&&<a className="inline-link" href={safeUrl(event.map_url)!} target="_blank" rel="noopener noreferrer">Abrir mapa <ExternalLink size={13}/></a>}</div></div>
      <Countdown date={event.start_at}/>
      {calendarUrl&&<div className="calendar-actions">
        {preview?<button className="outline" disabled><CalendarDays size={17}/> Adicionar ao Google Agenda</button>:<a className="outline" href={calendarUrl} target="_blank" rel="noopener noreferrer"><CalendarDays size={17}/> Adicionar ao Google Agenda <ExternalLink size={15}/></a>}
        <small>{preview?'Prévia: nenhuma modificação na agenda.':'Abra o evento preenchido e toque em Salvar.'}{!event.end_at&&!preview?' Sem término definido, sugerimos 2 horas; ajuste se precisar.':''}</small>
        <button className="calendar-fallback" disabled={preview} onClick={()=>calendar(event)}>Baixar .ics para outra agenda</button>
      </div>}
      {event.instructions&&<p className="chapter-instructions">{event.instructions}</p>}
    </div>
  </section>
}

export function RSVP({data, companions, setCompanions, disabled, act}: {data:Invitation; companions:number;setCompanions:(n:number)=>void;disabled:boolean;act:Act}) {
  return <section id="confirmacao" tabIndex={-1} className="chapter-section chapter-rsvp">
    <div className="rsvp-intro"><Heart size={26} strokeWidth={1.2}/><h2>Você vem?</h2><p>Vai ser especial compartilhar esse dia com você.</p>{data.event.rsvp_deadline_at&&<p className="deadline">Responda até {formatDate(data.event.rsvp_deadline_at,data.event.timezone)}.</p>}</div>
    <div className="chapter-rsvp-box">
      {data.event.instructions.trim()&&<aside className="rsvp-instructions"><Info size={20} aria-hidden="true"/><div><strong>Antes de confirmar</strong><p>{data.event.instructions}</p></div></aside>}
      {data.guest.rsvp_status!=='pending'&&<div className={'chapter-status '+data.guest.rsvp_status} role="status">{data.guest.rsvp_status==='confirmed'?<Check size={19}/>:<X size={19}/>}<div><strong>{data.guest.rsvp_status==='confirmed'?'Presença confirmada!':'Sua ausência foi registrada.'}</strong>{data.can_respond&&<small>Você pode alterar sua resposta abaixo.</small>}</div></div>}
      {data.can_respond?<>{data.guest.max_companions>0?<><label htmlFor="companions">Acompanhantes</label><select id="companions" value={companions} onChange={e=>setCompanions(Number(e.target.value))} disabled={disabled}>{Array.from({length:data.guest.max_companions+1},(_,i)=><option key={i} value={i}>{i===0?'Só eu':i+' acompanhante'+(i>1?'s':'')}</option>)}</select></>:<p>Convite individual.</p>}
        <button className="primary" disabled={disabled} onClick={()=>act('rsvp',{status:'confirmed',companions})}><Check size={19}/> {data.guest.rsvp_status==='confirmed'?'Atualizar minha presença':'Sim, estarei lá!'}</button>
        <button className="outline" disabled={disabled} onClick={()=>{if(data.guest.rsvp_status==='confirmed'&&!confirm('Cancelar sua presença? Seus acompanhantes e reservas de presentes também serão removidos.'))return;void act('rsvp',{status:'declined',companions:0})}}>Não poderei ir</button>
      </>:<p>O prazo de confirmação terminou. Fale com o organizador.</p>}
    </div>
  </section>
}

export function Gifts({data,disabled,act}:{data:Invitation;disabled:boolean;act:Act}) {
  if(!data.gifts.length)return null
  return <section id="presentes" tabIndex={-1} className="chapter-section chapter-gifts">
    <div className="section-heading"><div><span className="chapter-kicker">Um carinho extra</span><h2>Sugestões de presentes</h2></div><p>A sua presença já é um presente. Estas são apenas ideias, sem obrigação de comprar. Os valores, se informados, são aproximados.</p></div>
    {data.event.reservations_enabled&&<p className="reservation-hint">{data.can_respond&&data.guest.rsvp_status!=='confirmed'?'Confirme sua presença para reservar uma sugestão. ':''}Reservar é opcional e não realiza nenhuma compra ou cobrança.</p>}
    <div className="gift-grid">{data.gifts.map(g=>{const shelf=shelfData(g.description);return <article className={shelf?'gift-card book-feature':'gift-card'} key={g.id}>{shelf?<Shelf {...shelf}/>:<><span className="gift-icon"><GiftIcon size={25} strokeWidth={1.4}/></span><h3>{g.name}</h3><p>{g.description}</p></>}{g.price_cents!==null&&<strong>{brl(g.price_cents)}</strong>}{safeUrl(g.product_url)&&<a className="inline-link" href={safeUrl(g.product_url)!} target="_blank" rel="noopener noreferrer">Ver produto <ExternalLink size={15}/></a>}{data.event.reservations_enabled&&<button className="outline" disabled={disabled||!data.can_respond||data.guest.rsvp_status!=='confirmed'||(g.reserved&&!g.mine)} onClick={()=>act(g.mine?'cancel':'reserve',{gift_id:g.id})}>{g.mine?'Cancelar minha reserva':g.reserved?'Já reservado':'Reservar sugestão'}</button>}</article>})}</div>
  </section>
}

export function GuestMessage({data,message,setMessage,disabled,preview,isDemo,act}:{data:Invitation;message:string;setMessage:(value:string)=>void;disabled:boolean;preview:boolean;isDemo:boolean;act:Act}) {
 return <section id="recado" tabIndex={-1} className="chapter-section chapter-message"><div><Heart size={24} strokeWidth={1.3}/><h2>Deixe um<br/>pedacinho de você.</h2><p>Seu recado fica no painel privado de {data.event.host_name}. Ele não aparece aos demais convidados e não é enviado por WhatsApp nem e-mail.</p>{!data.can_respond&&<p>O prazo para editar o recado terminou.</p>}</div><form onSubmit={e=>{e.preventDefault();if(message.trim())void act('message',{content:message.trim()})}}>{data.message&&<p className="message-saved" role="status"><Check size={17}/> {isDemo?'Recado simulado.':'Seu recado já está salvo no painel do organizador.'}</p>}{preview&&<p>Prévia privada: o recado não será enviado.</p>}<label htmlFor="message">Seu recado para {data.event.host_name}</label><textarea id="message" value={message} onChange={e=>setMessage(e.target.value)} maxLength={1000} placeholder="Escreva aqui..." required disabled={disabled||!data.can_respond}/><small className="message-counter">{message.length}/1000 caracteres</small><button className="outline" disabled={disabled||!data.can_respond||!message.trim()}>{data.message?'Atualizar recado':'Enviar recado ao anfitrião'} <ArrowRight size={17}/></button></form></section>
}

export function InvitationView({initial,token,preview=false,isDemo=false,onExitPreview,previewStart,onUnavailable}:Props) {
  const [data,setData]=useState(initial),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const [companions,setCompanions]=useState(initial.guest.companions),[message,setMessage]=useState(initial.message||'')
  const [stage,setStage]=useState<'closed'|'opening'|'open'>(preview&&previewStart?'open':'closed')
  const headingRef=useRef<HTMLHeadingElement>(null)
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const requestLock=useRef(false)
  useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(""),2800);return()=>clearTimeout(id)},[notice,busy])
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[])
  useEffect(()=>{if(stage==='open'){if(preview&&previewStart){requestAnimationFrame(()=>scrollTo(previewStart));return}window.scrollTo(0,0);headingRef.current?.focus({preventScroll:true})}},[stage,preview,previewStart])
  function finishOpen(){if(timer.current)clearTimeout(timer.current);timer.current=null;setStage('open')}
  function open(){if(stage!=='closed')return;if(matchMedia('(prefers-reduced-motion: reduce)').matches){finishOpen();return}setStage('opening');timer.current=setTimeout(finishOpen,1350)}
  async function act(action:string,payload:Record<string,unknown>={}) {
    if(preview||requestLock.current)return
    requestLock.current=true;setBusy(true);setError('');setNotice('')
    try{
      let result:Invitation
      if(isDemo){
        if(action==='rsvp')result={...data,guest:{...data.guest,rsvp_status:payload.status as Status,companions:Number(payload.companions)},gifts:payload.status==='declined'?data.gifts.map(g=>g.mine?{...g,reserved:false,mine:false}:g):data.gifts}
        else if(action==='message')result={...data,message:String(payload.content)}
        else result={...data,gifts:data.gifts.map(g=>g.id===payload.gift_id?{...g,reserved:action==='reserve',mine:action==='reserve'}:g)}
      } else if(token)result=await guestAction(token,action,payload)
      else throw new Error('Convite indisponível.')
      setData(result)
      if(action==='rsvp')setCompanions(result.guest.companions)
      if(action==='message')setMessage(result.message||'')
      setNotice(isDemo?'Simulação concluída — nenhum dado real foi salvo.':action==='rsvp'?'Sua resposta foi salva!':action==='message'?'Recado salvo no painel do organizador.':'Lista atualizada.')
    }catch(e){
      const message=e instanceof Error?e.message:'Algo deu errado.'
      if(token&&invalidInvite(e)){onUnavailable?.(message);return}
      setError(message)
      if(token)try{const r=await guestAction(token,'view');setData(r);setCompanions(r.guest.companions)}
      catch(refreshError){if(invalidInvite(refreshError)){onUnavailable?.(refreshError instanceof Error?refreshError.message:message);return}}
    }
    finally{requestLock.current=false;setBusy(false)}
  }
  return <main style={appearance(data.event.design)} className={'invitation chapter-invitation theme-'+data.event.theme}>
    {(isDemo||preview)&&<div className="demo-bar"><span><Eye size={15}/> {isDemo?'Demonstração interativa · não salva respostas':'Prévia privada · ações desativadas'}</span>{preview?<button className="preview-back" onClick={onExitPreview}>Voltar <ArrowLeft size={14}/></button>:<a href="#">Voltar <ArrowLeft size={14}/></a>}</div>}
    <header className="chapter-nav"><span className="chapter-brand">✦ <span>invite.</span></span><span>{data.event.title}</span>{stage==='open'&&<button className="replay-link" onClick={()=>{setStage('closed');window.scrollTo(0,0);requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.envelope-trigger')?.focus({preventScroll:true}))}}>Rever abertura</button>}</header>
    {stage!=='open'?<Envelope event={data.event} guest={data.guest.name} opening={stage==='opening'} onOpen={open} onSkip={finishOpen}/>:<div className="chapter-reveal">
      <Cover event={data.event} guest={data.guest.name} headingRef={headingRef} hasGifts={data.gifts.length>0} showMessage/>
      <EventDetails event={data.event} preview={preview}/>
      <RSVP data={data} companions={companions} setCompanions={setCompanions} disabled={busy||preview} act={act}/>
      <Gifts data={data} disabled={busy||preview} act={act}/>
      <GuestMessage data={data} message={message} setMessage={setMessage} disabled={busy||preview} preview={preview} isDemo={isDemo} act={act}/>
      <footer className="chapter-footer"><span>✦</span><p>Que a vida nos reserve mais encontros.</p><em>{data.event.host_name}</em><small className="maker"><i aria-hidden="true">VO</i>Site criado e desenvolvido por Victor Oliveros</small></footer>
    </div>}
    {(notice||error)&&<div className={'toast '+(error?'error':'')} role={error?'alert':'status'}>{error||notice}<button aria-label="Fechar aviso" onClick={()=>{setError('');setNotice('')}}><X size={17}/></button></div>}
  </main>
}
