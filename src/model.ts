export type Status = 'pending'|'confirmed'|'declined'
export type EventData = {design?:import('./design').Design|null;id:string;title:string;host_name:string;age:number|null;description:string;venue:string;map_url:string|null;instructions:string;start_at:string|null;end_at:string|null;rsvp_deadline_at:string|null;timezone:string;theme:'midnight'|'garden'|'paper';status:'draft'|'published'|'archived';gifts_enabled:boolean;reservations_enabled:boolean}
export type Guest = {id:string;event_id:string;name:string;active:boolean;max_companions:number;companions:number;rsvp_status:Status;responded_at:string|null}
export type Gift = {id:string;name:string;description:string;price_cents:number|null;product_url:string|null;visible?:boolean;reserved?:boolean;mine?:boolean}
export type Invitation = {event:Omit<EventData,'id'|'status'|'gifts_enabled'>;guest:Pick<Guest,'name'|'max_companions'|'companions'|'rsvp_status'>;gifts:Gift[];can_respond:boolean;message:string|null}
export const statusLabel:Record<Status,string> = {pending:'Pendente',confirmed:'Confirmado',declined:'Recusado'}
export function totals(guests:Guest[]) {const active=guests.filter(g=>g.active);return {total:active.length,confirmed:active.filter(g=>g.rsvp_status==='confirmed').length,declined:active.filter(g=>g.rsvp_status==='declined').length,pending:active.filter(g=>g.rsvp_status==='pending').length,people:active.reduce((n,g)=>n+(g.rsvp_status==='confirmed'?1+g.companions:0),0)}}
export function safeUrl(value:string|null|undefined){try{const u=new URL(value||'');return ['https:','http:'].includes(u.protocol)?u.href:null}catch{return null}}
export const brl=(cents:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100)
export const formatDate=(value:string|null,tz:string)=>value?new Intl.DateTimeFormat('pt-BR',{dateStyle:'long',timeStyle:'short',timeZone:tz}).format(new Date(value)):'A definir'
export function dateInput(value:string|null){if(!value)return '';const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));return parts.replace(' ','T')}
export const dateIso=(input:string)=>input?new Date(input+'-03:00').toISOString():null
export function csvCell(value:unknown){let s=String(value??'');if(/^\s*[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
export function inviteLink(token:string){return (import.meta.env.DEV && import.meta.env.VITE_MOBILE_ORIGIN || location.origin)+location.pathname+'#t='+token}
export function download(name:string,contents:string,type:string){const url=URL.createObjectURL(new Blob([contents],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
type CalendarEvent=Invitation['event']
function eventTimes(event:CalendarEvent){
 const start=event.start_at?new Date(event.start_at):null
 if(!start||!Number.isFinite(start.getTime()))return null
 const explicitEnd=event.end_at?new Date(event.end_at):null
 const end=explicitEnd&&Number.isFinite(explicitEnd.getTime())&&explicitEnd>start?explicitEnd:new Date(start.getTime()+7200000)
 return {start,end}
}
const calendarStamp=(d:Date)=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')
const calendarDetails=(event:CalendarEvent)=>[event.instructions,event.description].filter(s=>s.trim()).join('\n\n')
export function googleCalendarUrl(event:CalendarEvent){
 const times=eventTimes(event)
 if(!times)return null
 const url=new URL('https://calendar.google.com/calendar/r/eventedit')
 url.search=new URLSearchParams({
  action:'TEMPLATE',text:event.title,
  dates:calendarStamp(times.start)+'/'+calendarStamp(times.end),
  stz:event.timezone,etz:event.timezone,
  location:event.venue,details:calendarDetails(event).slice(0,1800)
 }).toString()
 return url.href
}
export function calendar(event:CalendarEvent){
 const times=eventTimes(event)
 if(!times)return
 const esc=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,'\\$&')
 download('evento.ics',['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Invite Site//PT-BR','BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@invite-site','DTSTAMP:'+calendarStamp(new Date()),'DTSTART:'+calendarStamp(times.start),'DTEND:'+calendarStamp(times.end),'SUMMARY:'+esc(event.title),'LOCATION:'+esc(event.venue),'DESCRIPTION:'+esc(calendarDetails(event)),'END:VEVENT','END:VCALENDAR',''].join('\r\n'),'text/calendar;charset=utf-8')
}

export function inviteShareText(guestName:string,hostName:string,link:string){return `Oi, ${guestName}! Tenho um convite especial para você. 💌\n${link}\nCom carinho, ${hostName}`}
