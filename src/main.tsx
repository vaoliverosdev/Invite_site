import {bookList} from './invitation/Shelf'
import {Batch} from './Batch'
import React,{useCallback,useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {ArrowLeft,ArrowRight,CalendarDays,Check,ChevronRight,Copy,Gift as GiftIcon,Heart,LockKeyhole,MapPin,MessageCircle,Plus,RefreshCw,Search,Settings,Users,LogOut,ExternalLink,Eye,LayoutDashboard,Menu,X,Share2,Trash2,AlertTriangle} from 'lucide-react'
import type {Session} from '@supabase/supabase-js'
import {adminAction,edge,guestAction,supabase} from './api'
import {type EventData,type Guest,type Gift,type Invitation,type Status,csvCell,dateInput,dateIso,download,formatDate,inviteLink,statusLabel,totals,inviteShareText,brl,safeUrl} from './model'
import './style.css'
import './steps.css'
import './invitation/invitation.css'
import {DesignEditor} from './DesignEditor'
import {Palette} from 'lucide-react'
import {InvitationView} from './invitation/InvitationView'
import './final-polish.css'

const demo:Invitation={event:{title:'Capítulo XIX',host_name:'Victor',age:19,description:'A vida se escreve em encontros. Entre risadas, pequenas lembranças e tantas histórias, há pessoas que tornam a caminhada especial. Quero celebrar mais um capítulo ao lado de quem fez parte dela. E você faz parte disso.',venue:'Local a confirmar',map_url:null,instructions:'O mais importante é a sua presença. Venha como você é.',start_at:null,end_at:null,rsvp_deadline_at:null,timezone:'America/Sao_Paulo',theme:'midnight',reservations_enabled:true},guest:{name:'Pessoa especial',rsvp_status:'pending',companions:0,max_companions:1},gifts:[{id:'book',name:'Um livro para a coleção',description:['Livros com uma dedicatória são minha primeira escolha. São só sugestões, fique à vontade para escolher outra história!',...bookList].join('\n'),price_cents:null,product_url:null},{id:'coffee',name:'Café especial em grãos',description:'Adoro moer o café na hora.',price_cents:null,product_url:null}],can_respond:true,message:null}
const errText=(e:unknown)=>e instanceof Error?e.message:'Algo deu errado.'
const go=(hash:string)=>{location.hash=hash;window.scrollTo(0,0)}
function Brand(){return <a className="brand" href="#" aria-label="Início"><span className="brand-mark">✦</span> invite<span>.</span></a>}
function RealInvitation({token}:{token:string}){
 const [data,setData]=useState<Invitation|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true)
 const generation=useRef(0)
 const load=useCallback(async()=>{
  const request=++generation.current
  setLoading(true);setData(null);setError('')
  try{const result=await guestAction(token,'view');if(generation.current===request)setData(result)}
  catch(e){if(generation.current===request){setData(null);setError(errText(e))}}
  finally{if(generation.current===request)setLoading(false)}
 },[token])
 useEffect(()=>{void load();return()=>{generation.current++}},[load])
 return loading?<div className="center-screen"><span className="spinner"/> Abrindo seu convite…</div>:data&&!error?<InvitationView key={token} initial={data} token={token} onUnavailable={message=>{generation.current++;setData(null);setError(message);setLoading(false)}}/>:<div className="center-screen"><LockKeyhole size={32}/><h2>Convite indisponível</h2><p>{error}</p><button className="primary" onClick={load}>Tentar novamente</button><a href="#">Voltar</a></div>
}
function Home(){return <main className="landing"><header className="topbar"><Brand/><a className="outline" href="#admin"><LockKeyhole size={16}/> Organizador</a></header><div className="landing-main"><div><div className="eyebrow"><span/> CONVITES DIGITAIS</div><h1>Momentos<br/>merecem<br/><em>um convite.</em></h1><p>Crie uma experiência pessoal e acompanhe cada presença, de forma simples e segura.</p><div className="landing-actions"><a className="primary" href="#admin">Criar meu evento <ArrowRight size={18}/></a><a className="outline" href="#demo">Ver convite de exemplo <Eye size={17}/></a></div></div><div className="mock-wrap"><div className="mock-invite"><div className="mock-top">✦ <span>VOCÊ ESTÁ CONVIDADO</span></div><div className="mock-number">XIX</div><h2>Victor.</h2><p>Capítulo XIX</p><div className="mock-line"/><div className="mock-label">Para você, com carinho.</div><a href="#demo" className="primary">Abrir convite <ArrowRight size={16}/></a></div><div className="mock-tag"><Heart size={20}/> Feito para estar juntos.</div></div></div><footer>Convites digitais · <a href="#demo">Explorar demonstração</a></footer></main>}
function Login(){const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);return <main className="login-page"><Brand/><div className="login-card"><LockKeyhole size={28}/><h1>Seu espaço.</h1><p>Entre para organizar seus eventos.</p>{!supabase?<div className="setup-note"><strong>Configuração necessária</strong><p>Conecte seu projeto Supabase para ativar o painel real. O convite demonstrativo permanece disponível.</p><a className="primary" href="#demo">Explorar convite</a></div>:<form onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{const {error}=await supabase!.auth.signInWithPassword({email,password});if(error)throw new Error('E-mail ou senha inválidos.')}catch(e){setError(errText(e))}finally{setBusy(false)}}}><label>E-mail<input type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Senha<input type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>{error&&<p role="alert" className="error-text">{error}</p>}<button className="primary" disabled={busy}>{busy?'Entrando…':'Entrar'} <ArrowRight size={18}/></button></form>}<a href="#" className="back-link"><ArrowLeft size={16}/> Voltar ao início</a></div></main>}
type Metadata={sent_at:string|null;guest_id:string;issued_at:string;expires_at:string;revoked_at:string|null}
type Reservation={gift_id:string;guest_id:string}
type Message={guest_id:string;content:string;updated_at:string}
function Admin({session,onDirtyChange}:{session:Session;onDirtyChange:(dirty:boolean)=>void}){
 const [events,setEvents]=useState<EventData[]>([]),[selected,setSelected]=useState(''),[guests,setGuests]=useState<Guest[]>([]),[gifts,setGifts]=useState<Gift[]>([]),[metadata,setMetadata]=useState<Metadata[]>([]),[reservations,setReservations]=useState<Reservation[]>([]),[messages,setMessages]=useState<Message[]>([]),[tab,setTab]=useState('dashboard'),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[eventsLoaded,setEventsLoaded]=useState(false),[search,setSearch]=useState(''),[filter,setFilter]=useState('all'),[link,setLink]=useState<{url:string;guestName:string;guestId:string}|null>(null),[menu,setMenu]=useState(false),[preview,setPreview]=useState(false),[previewStart,setPreviewStart]=useState<string|undefined>(),[formDirty,setFormDirty]=useState(false),[detailsFor,setDetailsFor]=useState(''),[detailsFailed,setDetailsFailed]=useState(false),[correction,setCorrection]=useState<{guest:Guest;kind:'guest'|'rsvp'}|null>(null),[deleteTarget,setDeleteTarget]=useState<string|null>(null)
 const event=events.find(e=>e.id===selected)
 const mutationLock=useRef(false)
 const setDirty=useCallback((dirty:boolean)=>{setFormDirty(dirty);onDirtyChange(dirty)},[onDirtyChange])
 useEffect(()=>()=>onDirtyChange(false),[onDirtyChange])
 useEffect(()=>{if(tab!=='dashboard')setDeleteTarget(null)},[tab])
 async function loadEvents(){const {data,error}=await supabase!.from('events').select('*').order('created_at',{ascending:false});if(error)throw Error('Não foi possível carregar eventos.');setEvents(data as EventData[]);setEventsLoaded(true);setSelected(s=>s&&data.some(e=>e.id===s)?s:data[0]?.id||'')}
 async function loadDetails(id:string){const db=supabase!;const results=await Promise.all([db.from('guests').select('*').eq('event_id',id),db.from('gifts').select('*').eq('event_id',id).order('display_order').order('created_at'),db.from('gift_reservations').select('gift_id,guest_id').eq('event_id',id),db.from('messages').select('guest_id,content,updated_at').eq('event_id',id).order('updated_at',{ascending:false}),adminAction('metadata',{event_id:id})]);if(results.slice(0,4).some(r=>r.error))throw Error('Não foi possível carregar dados.');return {guests:results[0].data as Guest[],gifts:results[1].data as Gift[],reservations:results[2].data as Reservation[],messages:results[3].data as Message[],metadata:results[4] as Metadata[]}}
 async function refresh(){await loadEvents();if(selected){try{const d=await loadDetails(selected);setGuests(d.guests);setGifts(d.gifts);setReservations(d.reservations);setMessages(d.messages);setMetadata(d.metadata);setDetailsFor(selected);setDetailsFailed(false)}catch(e){setDetailsFailed(true);throw e}}}
 useEffect(()=>{loadEvents().catch(e=>setError(errText(e))).finally(()=>setLoading(false))},[])
 useEffect(()=>{let active=true;setDetailsFor('');setDetailsFailed(false);setGuests([]);setGifts([]);setMetadata([]);setReservations([]);setMessages([]);setLink(null);setBatch(false);setSearch('');setFilter('all');setCorrection(null);setDeleteTarget(null);if(selected)loadDetails(selected).then(d=>{if(active){setGuests(d.guests);setGifts(d.gifts);setReservations(d.reservations);setMessages(d.messages);setMetadata(d.metadata);setDetailsFor(selected)}}).catch(e=>{if(active){setDetailsFailed(true);setError(errText(e))}});return()=>{active=false}},[selected])
 async function run(fn:()=>Promise<unknown>,msg='Alterações salvas.',reload=true){
  if(mutationLock.current)return false
  mutationLock.current=true;setBusy(true);setError('');setNotice('')
  try{
   try{await fn()}catch(e){setError(errText(e));return false}
   setNotice(msg)
   if(reload)try{await refresh()}catch{setError('A alteração foi concluída, mas a lista não pôde ser atualizada. Use Atualizar antes de repetir a operação.')}
   return true
  }finally{mutationLock.current=false;setBusy(false)}
 }
 const action=(a:string,d:Record<string,unknown>={})=>run(async()=>{
  const result=await adminAction(a,{event_id:selected,...d})
  if(a==='archive'||(link?.guestId===d.guest_id&&['revoke_invite','deactivate_guest','update_guest'].includes(a)))setLink(null)
  if(a==='add_guest'){setSearch('');setFilter('all');setLink(null)}
  if(['save_event','publish','archive'].includes(a)&&result?.id){setEvents(old=>old.map(e=>e.id===result.id?result as EventData:e))}
  return result
 })
 const nextStep=(step:string)=>{setTab(step);if(step!=='guests'){setCorrection(null);setBatch(false)};if(step!=='dashboard')setDeleteTarget(null);setMenu(false);window.scrollTo(0,0)}
 const canLeave=()=>!formDirty||confirm('Há alterações que ainda não foram salvas. Sair sem salvar?')
 const openCorrection=(guest:Guest,kind:'guest'|'rsvp')=>{if(canLeave()){setDirty(false);setBatch(false);setCorrection({guest,kind});requestAnimationFrame(()=>document.getElementById('guest-correction')?.scrollIntoView({block:'start'}))}}
 const navigate=(step:string)=>{if(step===tab){setMenu(false);return}if(canLeave()){setDirty(false);nextStep(step)}else setMenu(false)}
 const openDelete=(id:string)=>{setDeleteTarget(id);requestAnimationFrame(()=>{const heading=document.getElementById('delete-event-title');heading?.focus({preventScroll:true});heading?.scrollIntoView({block:'center'})})}
 const removeEvent=(target:EventData,confirmation:string)=>run(async()=>{
  const result=await adminAction('delete_event',{event_id:target.id,confirmation,permanent:true})
  if(!result?.deleted||result.id!==target.id)throw Error('Não foi possível confirmar a exclusão. Atualize os eventos antes de tentar novamente.')
  const remaining=events.filter(e=>e.id!==target.id)
  setEvents(remaining);setSelected(current=>current===target.id?remaining[0]?.id||'':current)
  setDeleteTarget(null);setLink(null);setCorrection(null);setTab('dashboard')
  window.scrollTo(0,0)
 },'Evento "'+target.title+'" excluído permanentemente.',false)
 const ready=event && event.description.trim() && event.venue.trim() && event.start_at && event.rsvp_deadline_at && Date.parse(event.rsvp_deadline_at)>Date.now() && Date.parse(event.start_at)>=Date.parse(event.rsvp_deadline_at)
 const [now,setNow]=useState(Date.now)
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(id)},[])
 const closed=event?.status==='published'&&Date.parse(event.rsvp_deadline_at||'')<=now
 const [batch,setBatch]=useState(false)
 const currentLink=(id:string)=>metadata.find(m=>m.guest_id===id&&!m.revoked_at&&Date.parse(m.expires_at)>now)
 const activeLink=(id:string)=>!!currentLink(id)
 const sent=(id:string)=>currentLink(id)?.sent_at
 const mark=(id:string)=>{const m=currentLink(id);if(m)void action('mark_sent',{guest_id:id,issued_at:m.issued_at,sent:!m.sent_at})}
 const stats=totals(guests),archived=event?.status==='archived'
 const awaitingDetails=!!event&&detailsFor!==selected&&['dashboard','guests','gifts','messages'].includes(tab)
 const sentCount=guests.filter(g=>g.active&&sent(g.id)).length
 const exportCsv=()=>download('convidados.csv','\ufeff'+[['Nome','Status','Acompanhantes','Ativo','Envio do link atual','Data de envio (Brasília)'],...guests.map(g=>[g.name,statusLabel[g.rsvp_status],g.companions,g.active?'Sim':'Não',sent(g.id)?'Enviado':activeLink(g.id)?'A enviar':'Sem link ativo',sent(g.id)?formatDate(sent(g.id)!,'America/Sao_Paulo'):''])].map(row=>row.map(csvCell).join(';')).join('\r\n'),'text/csv;charset=utf-8')
 const nav=[['dashboard','Visão geral',LayoutDashboard],['editor','Editar evento',Settings],['design','Personalizar',Palette],['guests','Convidados',Users],['gifts','Sugestões de presentes',GiftIcon],['messages','Recados privados',MessageCircle]] as const
 if(preview&&event)return <InvitationView initial={{event,guest:{name:'Seu convidado',rsvp_status:'pending',companions:0,max_companions:0},gifts:event.gifts_enabled?gifts.filter(g=>g.visible):[],can_respond:true,message:null}} preview previewStart={previewStart} onExitPreview={()=>{window.scrollTo(0,0);setPreview(false);setPreviewStart(undefined)}}/>
 return <div className="admin-shell">{menu&&<button className="mobile-sidebar-backdrop" aria-label="Fechar menu" onClick={()=>setMenu(false)}/>}<aside className={'sidebar '+(menu?'visible':'')}><div className="sidebar-header"><Brand/><button className="mobile-sidebar-close" aria-label="Fechar menu lateral" onClick={()=>setMenu(false)}><X size={22}/></button></div><div className="sidebar-label">SEUS EVENTOS</div><select aria-label="Selecionar evento" value={selected} disabled={busy} onChange={e=>{if(canLeave()){setDirty(false);setSelected(e.target.value);setTab('dashboard')}setMenu(false)}}><option value="" disabled>Escolha um evento</option>{events.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select><button className="outline" disabled={busy} onClick={()=>navigate('new')}><Plus size={17}/> Criar convite</button><nav>{nav.map(([key,label,Icon])=><button key={key} className={tab===key?'active':''} disabled={!event||busy} onClick={()=>navigate(key)}><Icon size={19}/>{label}<ChevronRight size={15}/></button>)}</nav><div className="side-bottom"><small>{session.user.email}</small><button disabled={busy} onClick={()=>{if(canLeave())void supabase!.auth.signOut()}}><LogOut size={18}/> Sair</button></div></aside><main className="admin-main"><header className="admin-top"><button className="mobile-menu outline" onClick={()=>setMenu(!menu)} aria-label="Menu" aria-expanded={menu}><Menu size={20}/></button><div><small>Painel do organizador</small><h1>{tab==='new'?'Novo evento':event?.title||'Seus eventos'}</h1></div>{event&&<span className={'state '+event.status}>{({draft:'Rascunho',published:'Publicado',archived:'Arquivado'})[event.status]}</span>}<button className="outline refresh" onClick={()=>run(refresh,'Dados atualizados.',false)} disabled={busy} title="Atualizar"><RefreshCw size={17}/></button></header>
 {closed&&tab!=='new'&&<p className="alert error-text">Prazo de confirmação encerrado. Para receber respostas, atualize o prazo em Editar evento.</p>}
 {error&&<p className="alert error-text"  role="alert">{error}</p>}{notice&&<p className="alert" role="status"><Check size={16}/> {notice}</p>}
  {!loading && (tab==='new'||!event||(!archived&&['editor','dashboard','guests'].includes(tab)))&&
 <ol className="creation-path" aria-label="Etapas do convite">
 {['Festa','Detalhes','Revisão','Convidados'].map((name,i)=><li key={name} aria-current={i===(tab==='new'||!event?0:tab==='editor'?1:tab==='guests'?3:2)?'step':undefined}>{i+1}. {name}</li>)}
 </ol>}
 {loading?<p>Carregando…</p>:!eventsLoaded?<section className="panel"><p>Não foi possível carregar seus eventos.</p><button className="outline" disabled={busy} onClick={()=>run(refresh,'Dados atualizados.',false)}>Tentar novamente</button></section>:awaitingDetails?<section className="panel"><p>{detailsFailed?'Não foi possível carregar os dados desse evento.':'Carregando dados desse evento…'}</p>{detailsFailed&&<button className="outline" disabled={busy} onClick={()=>run(refresh,'Dados atualizados.',false)}>Tentar novamente</button>}</section>:tab==='new'||!event?<section className="panel"><h2>Criar convite</h2><p>Primeiro, dê um nome à festa. Depois você escolhe a data, revisa o convite e gera um link para cada pessoa.</p><form onChange={e=>{const values=new FormData(e.currentTarget);setDirty([...values.values()].some(v=>String(v).trim()))}} onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);let id='';if(await run(async()=>{const r=await adminAction('create_event',Object.fromEntries(f));id=r.id;setEvents(old=>[r as EventData,...old.filter(e=>e.id!==id)])},'Evento criado.')){setDirty(false);setSelected(id);nextStep('editor')}}}><label>Nome do evento<input name="title" required maxLength={120} placeholder="Ex.: Capítulo XIX"/></label><label>Nome do anfitrião<input name="host_name" required maxLength={80} placeholder="Victor"/></label><label>Idade (opcional)<input name="age" type="number" min="0" max="150"/></label><button className="primary" disabled={busy}>Salvar e preencher detalhes <ArrowRight size={17}/></button></form></section>:<>
 {tab==='dashboard'&&<><div className="admin-intro"><div><h2>{event.status==='draft'?'Revise seu convite':'Visão geral'}</h2><p>{event.status==='draft'?'Confira a prévia antes de publicar. Nenhum link será enviado automaticamente.':'Acompanhe as respostas e organize os detalhes.'}</p></div><button className="outline" onClick={()=>nextStep('design')}><Palette size={18}/> Personalizar</button><button className="primary" onClick={()=>{window.scrollTo(0,0);setPreviewStart(undefined);setPreview(true)}}><Eye size={18}/> Prévia do convite</button></div> {!archived&&<section className="panel publish-step">
 {event.status==='draft'?<>
 <h2>{ready?'Tudo pronto para publicar?':'Complete os detalhes'}</h2>
 <p>{formatDate(event.start_at,event.timezone)} · {event.venue||'Falta o local'}</p>
 <p>Confirmar até {formatDate(event.rsvp_deadline_at,event.timezone)}</p>
 {!ready&&<p>{!event.description.trim()?'Adicione uma mensagem. ':''}Informe o local e confira se o prazo é futuro e não passa do início da festa.</p>}
 <div className="row-actions"><button className="outline" onClick={()=>nextStep('editor')}>Editar detalhes</button>
 {ready&&<button className="primary" disabled={busy} onClick={async()=>{if(await action('publish'))nextStep('guests')}}>Publicar e adicionar convidados <ArrowRight size={16}/></button>}</div>
 </>:<button className="primary" onClick={()=>nextStep('guests')}>Convidados e links individuais <ArrowRight size={16}/></button>}
 </section>}
  {event.status==='published'&&<section className="panel send-review">
 <h2>Antes de enviar</h2>
 <p><strong>{event.title}</strong> · {formatDate(event.start_at,event.timezone)}</p>
 <p>{event.venue} · {event.map_url?'Mapa cadastrado':'Sem link do mapa'}</p>
 <p>Confirmar até {formatDate(event.rsvp_deadline_at,event.timezone)} (horário de Brasília)</p>
 <p>{event.description}</p>{event.instructions&&<p><strong>Orientações</strong> · {event.instructions}</p>}
 <p>{guests.filter(g=>g.active&&activeLink(g.id)).length} de {stats.total} convidados ativos com link válido. {sentCount} marcados como enviados.</p>
 <div className="row-actions"><button className="outline" onClick={()=>navigate('editor')}>Revisar dados</button><button className="outline" onClick={()=>navigate('guests')}>Preparar links</button></div>
 </section>}
 <div className="stat-grid">{[['Convidados',stats.total],['Confirmados',stats.confirmed],['Pendentes',stats.pending],['Recusados',stats.declined],['Pessoas esperadas',stats.people]].map(([label,n])=><article className="stat" key={label}><span>{label}</span><strong>{n}</strong></article>)}</div><div className="dashboard-grid"><section className="panel"><h2>Confirmações</h2><div className="progress"><i style={{width:(stats.confirmed/(stats.total||1)*100)+'%'}}/><i style={{width:(stats.pending/(stats.total||1)*100)+'%'}}/><i style={{width:(stats.declined/(stats.total||1)*100)+'%'}}/></div><p>{stats.confirmed} confirmados de {stats.total} convidados ativos.</p><button className="outline" onClick={()=>setTab('guests')}>Gerenciar convidados <ArrowRight size={16}/></button></section><section className="panel"><h2>Detalhes do evento</h2><p><CalendarDays size={16}/> {formatDate(event.start_at,event.timezone)}</p><p><MapPin size={16}/> {event.venue||'Local a definir'}</p><div className="row-actions">{event.status==='published'&&<button className="outline" disabled={busy} onClick={()=>{if(confirm('Arquivar bloqueia todos os convites. Continuar?'))void action('archive')}}>Arquivar evento</button>}<button className="outline danger-outline" disabled={busy} onClick={()=>openDelete(event.id)}><Trash2 size={16}/> Excluir evento</button></div></section><section className="panel dashboard-shortcut"><h2><GiftIcon size={20}/> Sugestões de presentes</h2><p>{event.gifts_enabled?(gifts.filter(g=>g.visible).length?gifts.filter(g=>g.visible).length+' sugestão(ões) visível(is) no convite.':'Nenhuma sugestão visível. Cadastre ao menos uma para exibir a lista.'):'Lista oculta dos convidados.'}</p><button className="outline" onClick={()=>nextStep('gifts')}>Configurar presentes <ArrowRight size={16}/></button></section><section className="panel dashboard-shortcut"><h2><MessageCircle size={20}/> Recados privados</h2><p>{messages.length?messages.length+' recado(s) recebido(s).':'Os recados enviados pelo convite aparecerão aqui.'}</p><button className="outline" onClick={()=>nextStep('messages')}>Abrir recados <ArrowRight size={16}/></button></section></div>{deleteTarget===event.id&&<EventDeleteConfirmation key={event.id+event.title} event={event} busy={busy} guests={guests.length} gifts={gifts.length} messages={messages.length} onCancel={()=>setDeleteTarget(null)} onConfirm={confirmation=>removeEvent(event,confirmation)}/>}</>}
 {tab==='design'&&<DesignEditor key={event.id} event={event} busy={busy} onDirtyChange={setDirty} save={async design=>{
   const ok=await run(async()=>{const {error}=await supabase!.rpc('save_design',{event_id:event.id,design});if(error)throw Error('Não foi possível salvar a personalização. Tente novamente.')},'Personalização salva.')
   if(ok){setDirty(false);nextStep('dashboard')}
 }}/>}
 {tab==='editor'&&<EventEditor key={event.id+event.status} event={event} busy={busy} onDirtyChange={setDirty} save={async d=>{const {design,...fields}=d;const ok=await action('save_event',fields);if(ok){setDirty(false);nextStep('dashboard')}return ok}}/>}
 {tab==='guests'&&<section className="panel"><div className="section-heading"><div><h2>Convidados</h2><p>Adicione um nome e o limite de acompanhantes. Depois, gere e copie o link dessa pessoa.</p>{event.status==='draft'&&<button className="outline" onClick={()=>nextStep('dashboard')}>Revisar para publicar</button>}</div><button className="outline" onClick={exportCsv}>Exportar CSV</button></div>
 <p><strong>{sentCount} {sentCount===1?'enviado':'enviados'} · {stats.total-sentCount} a enviar</strong> — marque manualmente após enviar. Não é confirmação de leitura.</p>
 {!archived&&!correction&&<button className="outline batch-toggle" disabled={busy} onClick={()=>{if(canLeave()){setDirty(false);setBatch(!batch)}}}>{batch?'Adicionar um por vez':'Cadastrar em massa'}</button>}
 {batch&&!archived?<Batch guests={guests} dirty={setDirty} busy={busy} save={async rows=>{
 let added=0
 const ok=await run(async()=>{const r=await adminAction('bulk_guests',{event_id:selected,rows});added=r.added;setSearch('');setFilter('all')},'Lista processada.')
 return ok?added:null
 }}/>:correction?<GuestCorrection key={correction.guest.id+correction.kind} guest={correction.guest} kind={correction.kind} busy={busy} onDirtyChange={setDirty} onCancel={()=>{if(canLeave()){setDirty(false);setCorrection(null)}}} save={async fields=>{const ok=await action(correction.kind==='guest'?'update_guest':'admin_rsvp',{guest_id:correction.guest.id,...fields});if(ok){setDirty(false);setCorrection(null)}return ok}}/>:!archived&&<form className="inline-form" onChange={e=>{const f=new FormData(e.currentTarget);setDirty(!!String(f.get('name')||'').trim()||Number(f.get('max_companions'))!==0)}} onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const f=new FormData(form);if(await action('add_guest',{name:f.get('name'),max_companions:Number(f.get('max_companions'))})){form.reset();setDirty(false)}}}><label>Nome<input name="name" required maxLength={120} placeholder="Nome do convidado"/></label><label>Acompanhantes<input name="max_companions" type="number" min="0" max="10" defaultValue="0" required/></label><button className="primary" disabled={busy}><Plus size={17}/> Adicionar</button></form>}{link&&!archived&&guests.some(g=>g.id===link.guestId&&g.active)&&<div className="link-box"><strong>Convite para {link.guestName}</strong><p>Copie ou compartilhe o link antes de sair. Quem possuir este link pode responder por essa pessoa. Uma nova emissão invalida o anterior.</p><a className="inline-link" target="_blank" rel="noreferrer" href={link.url}>Conferir convite real em outra aba</a><input readOnly value={link.url} aria-label="Link individual" onFocus={e=>e.target.select()}/><div className="row-actions"><button className="primary" onClick={async()=>{try{await navigator.clipboard.writeText(link.url);setNotice('Link copiado.')}catch{setNotice('Selecione o link e copie manualmente.')}}}><Copy size={16}/> Copiar link</button><button className="outline" onClick={async()=>{const text=inviteShareText(link.guestName,event.host_name,link.url);try{if(navigator.share){await navigator.share({text})}else{await navigator.clipboard.writeText(text);setNotice('Mensagem copiada. Cole no WhatsApp da pessoa.')}}catch(e){if(!(e instanceof DOMException&&e.name==='AbortError'))setNotice('Não foi possível compartilhar. Use Copiar link.')}}}><Share2 size={16}/> {typeof navigator.share==='function'?'Compartilhar':'Copiar mensagem'}</button><button className="outline" disabled={busy||!activeLink(link.guestId)} onClick={()=>mark(link.guestId)}>{sent(link.guestId)?'Desfazer envio registrado':'Marcar como enviado'}</button><button className="outline" onClick={()=>setLink(null)}>Fechar</button></div></div>}<div className="filters"><label><Search size={16}/><input aria-label="Buscar convidado" placeholder="Buscar..." value={search} onChange={e=>setSearch(e.target.value)}/></label><select aria-label="Filtrar resposta" value={filter} onChange={e=>setFilter(e.target.value)}><option value="sent">Enviados</option><option value="unsent">A enviar</option><option value="missing">Sem link ativo</option>{['all','pending','confirmed','declined'].map(s=><option key={s} value={s}>{s==='all'?'Todas as respostas':statusLabel[s as Status]}</option>)}</select></div><div className="guest-list">{guests.filter(g=>g.name.toLowerCase().includes(search.toLowerCase())&&(filter==='all'||(filter==='sent'&&g.active&&!!sent(g.id))||(filter==='unsent'&&g.active&&!sent(g.id))||g.rsvp_status===filter||(filter==='missing'&&g.active&&!activeLink(g.id)))).map(g=><div className="guest-row" key={g.id}><div className="avatar">{g.name.charAt(0).toUpperCase()}</div><div className="guest-name"><strong>{g.name}</strong><small>{g.active?statusLabel[g.rsvp_status]:'Inativo'} · {g.companions} acomp. {g.active&&!archived&&(sent(g.id)?'· Enviado em '+formatDate(sent(g.id)!,event.timezone):activeLink(g.id)?'· Link ativo, a enviar':'· Sem link ativo')}</small></div>{!archived&&g.active&&<div className="row-actions"><button disabled={busy||closed||event.status!=='published'} className="outline" onClick={()=>{if(link&&link.guestId!==g.id&&!sent(link.guestId)&&!confirm('O link de '+link.guestName+' sairá da tela. Você já o guardou?'))return;if(activeLink(g.id)&&!confirm('Gerar novo link invalida o anterior. Continuar?'))return;setLink(null);void run(async()=>{const r=await edge({action:'issue',guest_id:g.id},session.access_token);setLink({url:inviteLink(r.token),guestName:g.name,guestId:g.id});requestAnimationFrame(()=>document.querySelector('.link-box')?.scrollIntoView({block:'center'}))},'Link gerado.')}}><Copy size={15}/> {activeLink(g.id)?'Substituir link':'Gerar link'}</button>{activeLink(g.id)&&<button disabled={busy} onClick={()=>{if(confirm('Revogar o convite de '+g.name+'? O link enviado deixará de funcionar.'))void action('revoke_invite',{guest_id:g.id})}}>Revogar</button>}{activeLink(g.id)&&<button className="outline" disabled={busy} onClick={()=>mark(g.id)}>{sent(g.id)?'Desfazer envio registrado':'Marcar como enviado'}</button>}<button disabled={busy} onClick={()=>openCorrection(g,'guest')}>Editar</button><button disabled={busy} onClick={()=>openCorrection(g,'rsvp')}>Corrigir RSVP</button><button disabled={busy} onClick={()=>{if(confirm('Desativar convidado e revogar o link?'))void action('deactivate_guest',{guest_id:g.id})}}>Desativar</button></div>}</div>)}{guests.length===0&&<p className="empty">Nenhum convidado cadastrado.</p>}</div></section>}
 {tab==='gifts'&&<GiftManager key={event.id} event={event} gifts={gifts} reservations={reservations} archived={archived} busy={busy} action={action} onDirtyChange={setDirty} configure={changes=>{const {design,...fields}=event;return action('save_event',{...fields,...changes})}} onPreview={()=>{if(canLeave()){setDirty(false);setPreviewStart('presentes');setPreview(true)}}}/>}
 {tab==='messages'&&<section className="panel"><div className="section-heading"><div><h2>Recados privados · {messages.length}</h2><p>As mensagens recebidas pelos links individuais ficam apenas neste painel do evento. Cada convidado pode atualizar seu próprio recado até o prazo de confirmação. Use Atualizar para verificar novas mensagens.</p></div><button className="outline" onClick={()=>run(refresh,'Recados atualizados.',false)} disabled={busy}><RefreshCw size={16}/> Atualizar recados</button></div>{messages.length===0?<p className="empty">Nenhum recado recebido ainda.</p>:messages.map(m=><article className="message-item" key={m.guest_id}><strong>{guests.find(g=>g.id===m.guest_id)?.name||'Convidado'}</strong>{m.updated_at&&<small className="message-date">{formatDate(m.updated_at,event.timezone)}</small>}<p>{m.content}</p></article>)}</section>}
 </>}
 </main></div>
}
function EventDeleteConfirmation({event,busy,guests,gifts,messages,onCancel,onConfirm}:{event:EventData;busy:boolean;guests:number;gifts:number;messages:number;onCancel:()=>void;onConfirm:(confirmation:string)=>Promise<boolean>}){
 const [confirmation,setConfirmation]=useState('')
 const matches=confirmation.trim()===event.title.trim()
 const status=({draft:'Rascunho',published:'Publicado',archived:'Arquivado'})[event.status]
 return <section className="panel event-delete-confirmation" aria-labelledby="delete-event-title">
  <h2 id="delete-event-title" tabIndex={-1}><AlertTriangle size={23}/> Excluir evento permanentemente</h2>
  <div className="delete-event-identification"><strong>{event.title}</strong><small>{status} · {formatDate(event.start_at,event.timezone)}</small></div>
  <p id="delete-event-warning">Esta ação exclui o evento selecionado e sua personalização, fotos, convidados, confirmações de presença, presentes, reservas e recados. Todos os links individuais deixam de funcionar. Não é possível desfazer pelo painel.</p>
  <p className="delete-event-counts">{guests} convidado(s) · {gifts} sugestão(ões) de presente · {messages} recado(s)</p>
  <form aria-describedby="delete-event-warning" onSubmit={e=>{e.preventDefault();if(matches&&!busy)void onConfirm(confirmation)}}>
   <label htmlFor="delete-event-name">Digite o nome exato do evento para confirmar</label>
   <input id="delete-event-name" value={confirmation} onChange={e=>setConfirmation(e.target.value)} maxLength={120} autoComplete="off" required disabled={busy}/>
   <div className="row-actions"><button className="outline" type="button" disabled={busy} onClick={onCancel}>Cancelar</button><button className="primary danger-primary" disabled={busy||!matches}><Trash2 size={17}/> {busy?'Excluindo…':'Excluir permanentemente'}</button></div>
  </form>
 </section>
}

function GuestCorrection({guest,kind,busy,save,onCancel,onDirtyChange}:{guest:Guest;kind:'guest'|'rsvp';busy:boolean;save:(fields:Record<string,unknown>)=>Promise<boolean>;onCancel:()=>void;onDirtyChange:(dirty:boolean)=>void}){
 const [name,setName]=useState(guest.name),[limit,setLimit]=useState(String(guest.max_companions)),[status,setStatus]=useState<Status>(guest.rsvp_status),[companions,setCompanions]=useState(String(guest.companions)),[reason,setReason]=useState(''),[error,setError]=useState('')
 const dirty=kind==='guest'?name!==guest.name||limit!==String(guest.max_companions):status!==guest.rsvp_status||companions!==String(guest.companions)||!!reason
 useEffect(()=>{onDirtyChange(dirty);return()=>onDirtyChange(false)},[dirty,onDirtyChange])
 async function submit(e:React.FormEvent){
  e.preventDefault();setError('')
  if(kind==='guest'){
   const n=Number(limit)
   if(!name.trim()||limit===''||!Number.isInteger(n)||n<0||n>10){setError('Informe um nome e um limite válido entre 0 e 10.');return}
   if(n<guest.companions){setError('O limite não pode ser menor que os acompanhantes já confirmados. Corrija a resposta de presença primeiro.');return}
   await save({name:name.trim(),max_companions:n})
  }else{
   const n=status==='confirmed'?Number(companions):0
   if(!reason.trim()||!Number.isInteger(n)||n<0||n>guest.max_companions||(status==='confirmed'&&companions==='')){setError('Informe o motivo e um número de acompanhantes dentro do limite.');return}
   await save({status,companions:n,reason:reason.trim()})
  }
 }
 return <section id="guest-correction" className="guest-correction"><h3>{kind==='guest'?'Editar dados':'Corrigir presença'} · {guest.name}</h3><form onSubmit={submit} noValidate>
  {kind==='guest'?<><label>Nome do convidado<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label><label>Limite de acompanhantes (0–10)<input required type="number" min="0" max="10" step="1" value={limit} onChange={e=>setLimit(e.target.value)}/></label><small>{guest.companions} acompanhante(s) já confirmado(s).</small></>:<>
   <label>Resposta<select value={status} onChange={e=>setStatus(e.target.value as Status)}>{(['pending','confirmed','declined'] as const).map(v=><option key={v} value={v}>{statusLabel[v]}</option>)}</select></label>
   {status==='confirmed'&&<label>Acompanhantes confirmados<input type="number" min="0" max={guest.max_companions} step="1" required value={companions} onChange={e=>setCompanions(e.target.value)}/></label>}
   <label>Motivo da correção<textarea required maxLength={250} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Ex.: confirmação informada pessoalmente."/></label></>}
  {error&&<p role="alert" className="error-text">{error}</p>}<div className="row-actions"><button className="primary" disabled={busy}>Salvar correção</button><button className="outline" type="button" disabled={busy} onClick={onCancel}>Cancelar</button></div>
 </form></section>
}

function EventEditor({event,busy,save,onDirtyChange}:{event:EventData;busy:boolean;onDirtyChange:(dirty:boolean)=>void;save:(d:Record<string,unknown>)=>Promise<boolean>}){const [draft,setDraft]=useState(event);const dirty=Object.keys(draft).some(key=>key!=='design'&&draft[key as keyof EventData]!==event[key as keyof EventData]);useEffect(()=>{onDirtyChange(dirty);return()=>onDirtyChange(false)},[dirty,onDirtyChange]);const change=(k:keyof EventData,v:unknown)=>setDraft(d=>({...d,[k]:v}));const readonly=event.status==='archived';return <section className="panel editor"><h2>Detalhes do convite</h2><p>Para publicar, preencha a mensagem, o local, a data e o prazo de confirmação. Você pode salvar e terminar depois.</p><form onSubmit={e=>{e.preventDefault();if(!draft.title.trim()||!draft.host_name.trim())return alert('Preencha o título e o anfitrião.')
 if(draft.end_at&&(!draft.start_at||Date.parse(draft.end_at)<=Date.parse(draft.start_at)))return alert('O término deve ser depois do início.')
 if(draft.rsvp_deadline_at&&(!draft.start_at||Date.parse(draft.rsvp_deadline_at)>Date.parse(draft.start_at)))return alert('O prazo de confirmação não pode passar do início do evento.')
 if(event.status==='published'&&(!draft.venue.trim()||!draft.description.trim()||!draft.start_at||!draft.rsvp_deadline_at))return alert('Preencha o local, a mensagem, o início e o prazo.')
 if(event.status==='published'&&!confirm('Alterar informações de evento publicado? Avise seus convidados se a data, o local ou os valores mudarem. Links ainda válidos acompanham a nova data; links revogados ou expirados precisam de nova emissão.'))return;void save(draft)}}><div className="form-grid"><label>Título<input required maxLength={120} value={draft.title} onChange={e=>change('title',e.target.value)}/></label><label>Anfitrião<input required maxLength={80} value={draft.host_name} onChange={e=>change('host_name',e.target.value)}/></label><label>Idade<input type="number" min="0" max="150" value={draft.age??''} onChange={e=>change('age',e.target.value===''?null:Number(e.target.value))}/></label><label>Tema<select value={draft.theme} onChange={e=>change('theme',e.target.value)}><option value="midnight">Capítulo · azul noturno</option><option value="garden">Jardim · verde</option><option value="paper">Papel · creme</option></select></label><label>Início (horário de Brasília)<input type="datetime-local" value={dateInput(draft.start_at)} onChange={e=>change('start_at',dateIso(e.target.value))}/></label><label>Término opcional<input type="datetime-local" value={dateInput(draft.end_at)} onChange={e=>change('end_at',dateIso(e.target.value))}/></label><label>Confirmar presença até (Brasília)<input type="datetime-local" value={dateInput(draft.rsvp_deadline_at)} onChange={e=>change('rsvp_deadline_at',dateIso(e.target.value))}/></label><label>Local<input maxLength={300} value={draft.venue} onChange={e=>change('venue',e.target.value)}/></label></div><label>Link do mapa<input type="url" value={draft.map_url??''} onChange={e=>change('map_url',e.target.value||null)}/></label><label>Mensagem do convite<textarea maxLength={4000} value={draft.description} onChange={e=>change('description',e.target.value)}/></label><label>Orientações para convidados<textarea maxLength={2000} value={draft.instructions} onChange={e=>change('instructions',e.target.value)} placeholder="Ex.: cada convidado pagará seu próprio rodízio. Informe o valor confirmado, se desejar."/></label><small>Inclua aqui valores, pagamento, bebidas, dress code ou outros avisos. O texto aparecerá nos detalhes do encontro e antes de confirmar presença.</small>{!draft.instructions.trim()&&<button className="outline payment-template" type="button" onClick={()=>change('instructions','Vamos celebrar em um rodízio de pizza! Cada convidado pagará seu próprio rodízio.')}>Usar sugestão para rodízio (editável)</button>}<label className="check-label"><input type="checkbox" checked={draft.gifts_enabled} onChange={e=>change('gifts_enabled',e.target.checked)}/> Mostrar sugestões de presentes</label><small>Cadastre e visualize os itens na aba Sugestões de presentes. A seção aparece aos convidados se houver itens visíveis e esta opção estiver ativada.</small><label className="check-label"><input type="checkbox" checked={draft.reservations_enabled} onChange={e=>change('reservations_enabled',e.target.checked)}/> Permitir reservas (desativar libera reservas existentes)</label><button className="primary" disabled={busy||readonly}>Salvar e revisar <Check size={18}/></button></form></section>}
function GiftManager({event,gifts,reservations,archived,busy,action,configure,onPreview,onDirtyChange}:{event:EventData;gifts:Gift[];reservations:Reservation[];archived:boolean;busy:boolean;action:(a:string,d?:Record<string,unknown>)=>Promise<boolean>;configure:(changes:Partial<EventData>)=>Promise<boolean>;onPreview:()=>void;onDirtyChange:(dirty:boolean)=>void}){
 const [editing,setEditing]=useState<Gift|null>(null),[draftDirty,setDraftDirty]=useState(false)
 useEffect(()=>{onDirtyChange(draftDirty);return()=>onDirtyChange(false)},[draftDirty,onDirtyChange])
 function chooseGift(gift:Gift|null){
  if(editing?.id===gift?.id)return
  if(draftDirty&&!confirm('Há alterações que ainda não foram salvas. Descartar a sugestão em edição?'))return
  setDraftDirty(false);setEditing(gift)
 }
 function giftDirty(form:HTMLFormElement){
  const f=new FormData(form)
  setDraftDirty(String(f.get('name')||'')!==(editing?.name||'')||String(f.get('description')||'')!==(editing?.description||'')||String(f.get('product_url')||'')!==(editing?.product_url||'')||String(f.get('price')||'')!==(editing?.price_cents!=null?String(editing.price_cents/100):''))
 }
 const visible=gifts.filter(g=>g.visible).length
 const showing=event.gifts_enabled&&visible>0
 async function toggleList(){
  if(event.gifts_enabled&&reservations.length&&!confirm('Ocultar a lista libera as reservas existentes. Continuar?'))return
  await configure({gifts_enabled:!event.gifts_enabled})
 }
 async function toggleReservations(){
  if(event.reservations_enabled&&reservations.length&&!confirm('Desativar reservas libera as reservas existentes. Continuar?'))return
  await configure({reservations_enabled:!event.reservations_enabled})
 }
 return <section className="panel gifts-manager">
  <div className="section-heading"><div><h2>Sugestões de presentes</h2><p>Lista opcional para os convidados. Você escolhe o que mostrar; não há compras ou cobranças pelo site.</p></div><button className="outline" disabled={!showing||busy} onClick={onPreview}><Eye size={17}/> Prévia da lista</button></div>
  <div className="gift-settings">
   <div><strong>{showing?'Visível no convite':event.gifts_enabled?'Ativada · sem sugestões visíveis':'Lista oculta'}</strong><p>{showing?visible+' sugestão(ões) publicada(s).':event.gifts_enabled?'Adicione pelo menos um item visível para que a seção apareça no convite.':'Você pode editar a lista sem exibi-la aos convidados.'}</p></div>
   {!archived&&<button className="outline" disabled={busy} onClick={toggleList}>{event.gifts_enabled?'Ocultar lista do convite':'Mostrar lista no convite'}</button>}
   <div><strong>{event.reservations_enabled?'Reservas opcionais ativadas':'Somente consulta, sem reservas'}</strong><p>Se ativadas, convidados confirmados podem sinalizar qual sugestão pretendem escolher. A reserva não é uma compra.</p></div>
   {!archived&&<button className="outline" disabled={busy} onClick={toggleReservations}>{event.reservations_enabled?'Desativar reservas':'Permitir reservas'}</button>}
  </div>
  {!archived&&<form key={editing?.id||'new'} onChange={e=>giftDirty(e.currentTarget)} onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;const data=Object.fromEntries(new FormData(f));if(await action('save_gift',{...data,name:String(data.name).trim(),gift_id:editing?.id,price_cents:data.price?Math.round(Number(data.price)*100):null})){setDraftDirty(false);setEditing(null);f.reset()}}}>
   <h3>{editing?'Editar sugestão':'Nova sugestão'}</h3>
   <div className="form-grid"><label>Nome do presente<input name="name" required maxLength={120} defaultValue={editing?.name} placeholder="Nome ou tipo de presente"/></label><label>Preço aproximado (R$) <small>Opcional</small><input name="price" type="number" min="0" step=".01" defaultValue={editing?.price_cents!=null?editing.price_cents/100:''}/></label></div>
   <label>Descrição ou preferências<textarea name="description" maxLength={1000} defaultValue={editing?.description} placeholder="Modelo, detalhes ou preferências, se desejar."/></label>
   <label>Link do produto (opcional)<input name="product_url" type="url" defaultValue={editing?.product_url||''} placeholder="https://..."/></label>
   <div className="row-actions"><button className="primary" disabled={busy}>{editing?'Salvar sugestão':'Adicionar sugestão'} <Plus size={16}/></button>{editing&&<button type="button" className="outline" onClick={()=>chooseGift(null)}>Cancelar</button>}</div>
  </form>}
  {gifts.length===0?<p className="empty">Nenhuma sugestão cadastrada. Crie a primeira acima; nada é publicado automaticamente como exemplo.</p>:<div className="gift-grid admin-gifts">{gifts.map(g=><article className="gift-card" key={g.id}><GiftIcon size={22}/><h3>{g.name}</h3>{g.description&&<p>{g.description}</p>}{g.price_cents!=null&&<strong>{brl(g.price_cents)}</strong>}{safeUrl(g.product_url)&&<a className="inline-link" href={safeUrl(g.product_url)!} target="_blank" rel="noopener noreferrer">Ver produto <ExternalLink size={15}/></a>}<small>{g.visible?(event.gifts_enabled?'Visível':'Visível ao ativar lista'):'Oculto'} · {reservations.some(r=>r.gift_id===g.id)?'Reservado':'Livre'}</small>{!archived&&<div className="row-actions"><button disabled={busy} onClick={()=>{chooseGift(g);requestAnimationFrame(()=>document.querySelector('.gifts-manager form')?.scrollIntoView({block:'start'}))}}>Editar</button><button disabled={busy} onClick={()=>action('toggle_gift',{gift_id:g.id})}>{g.visible?'Ocultar':'Exibir'}</button>{reservations.some(r=>r.gift_id===g.id)&&<button disabled={busy} onClick={()=>{if(confirm('Liberar a reserva?'))void action('release_gift',{gift_id:g.id})}}>Liberar</button>}</div>}</article>)}</div>}
 </section>
}
function App(){
 const [route,setRoute]=useState(location.hash),[session,setSession]=useState<Session|null>(null),[authLoading,setAuthLoading]=useState(!!supabase)
 const currentRoute=useRef(location.hash),dirtyRef=useRef(false)
 const trackDirty=useCallback((dirty:boolean)=>{dirtyRef.current=dirty},[])
 useEffect(()=>{
  const handler=()=>{
   const next=location.hash
   if(next===currentRoute.current)return
   if(dirtyRef.current&&!confirm('Há alterações que ainda não foram salvas. Sair sem salvar?')){
    history.replaceState(null,'',location.pathname+location.search+currentRoute.current);return
   }
   dirtyRef.current=false;currentRoute.current=next;setRoute(next);window.scrollTo(0,0)
  }
  const unload=(e:BeforeUnloadEvent)=>{if(dirtyRef.current){e.preventDefault();e.returnValue=''}}
  window.addEventListener('hashchange',handler);window.addEventListener('beforeunload',unload)
  return()=>{window.removeEventListener('hashchange',handler);window.removeEventListener('beforeunload',unload)}
 },[])
 useEffect(()=>{if(!supabase)return;const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>{setSession(s);setAuthLoading(false)});return()=>subscription.unsubscribe()},[])
 if(route.startsWith('#t='))return <RealInvitation key={route} token={route.slice(3)}/>
 if(route==='#demo')return <InvitationView initial={demo} isDemo/>
 if(route==='#admin')return authLoading?<div className="center-screen">Carregando…</div>:session?<Admin key={session.user.id} session={session} onDirtyChange={trackDirty}/>:<Login/>
 return <Home/>
}
createRoot(document.getElementById('root')!).render(<App/>)
