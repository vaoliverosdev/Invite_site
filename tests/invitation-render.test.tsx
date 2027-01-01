import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {describe,it,expect} from 'vitest'
import {InvitationView, RSVP, EventDetails, Gifts, GuestMessage} from '../src/invitation/InvitationView'
import type {Invitation} from '../src/model'
const initial:Invitation={
  event:{title:'Meu encontro',host_name:'Ana',age:30,description:'Uma mensagem',venue:'A definir',map_url:null,instructions:'',start_at:null,end_at:null,rsvp_deadline_at:null,timezone:'America/Sao_Paulo',theme:'garden',reservations_enabled:false},
  guest:{name:'João',max_companions:0,companions:0,rsvp_status:'pending'},gifts:[],can_respond:true,message:null,
}
describe('Invitation opening',()=>{
  it('renders a personalized accessible invitation with the selected theme and derived numeral',()=>{
    const html=renderToStaticMarkup(<InvitationView initial={initial} isDemo/>)
    expect(html).toContain('theme-garden')
    expect(html).toContain('Meu encontro')
    expect(html).toContain('João')
    expect(html).toContain('XXX')
    expect(html).toContain('aria-label="Abrir envelope"')
    expect(html).toContain('Pular abertura')
    expect(html).toContain('não salva respostas')
    expect(html).not.toContain('XIX')
  })
  it('opens the private preview without exposing the token or demo banner',()=>{
    const html=renderToStaticMarkup(<InvitationView initial={initial} preview onExitPreview={()=>{}}/>)
    expect(html).toContain('Prévia privada')
    expect(html).toContain('ações desativadas')
    expect(html).not.toContain('Demonstração interativa')
    expect(html).toContain('preview-back')
  })
})

describe('Transparent guest confirmation',()=>{
  it('renders payment instructions before the confirmation CTA',()=>{
    const instructions='Cada convidado pagará seu próprio rodízio. Valor de exemplo: R$ XX.'
    const data={...initial,event:{...initial.event,instructions}}
    const html=renderToStaticMarkup(<RSVP data={data} companions={0} setCompanions={()=>{}} disabled={false} act={async()=>{}}/>)
    expect(html).toContain('Antes de confirmar')
    expect(html).toContain(instructions)
    expect(html.indexOf(instructions)).toBeLessThan(html.indexOf('Sim, estarei lá!'))
  })
  it('does not add a payment notice if there are no instructions',()=>{
    const html=renderToStaticMarkup(<RSVP data={initial} companions={0} setCompanions={()=>{}} disabled={false} act={async()=>{}}/>)
    expect(html).not.toContain('Antes de confirmar')
  })
})

describe('Guest calendar, gift list and private messages',()=>{
 const dated={...initial.event,start_at:'2099-01-11T22:00:00Z'}
 const act=async()=>{}
 it('opens Google Agenda separately from the explicit ICS fallback, disabled in preview',()=>{
  const html=renderToStaticMarkup(<EventDetails event={dated}/>)
  expect(html).toContain('https://calendar.google.com/calendar/r/eventedit')
  expect(html).toContain('Adicionar ao Google Agenda')
  expect(html).toContain('Baixar .ics para outra agenda')
  expect(html).toContain('rel="noopener noreferrer"')
  expect(renderToStaticMarkup(<EventDetails event={dated} preview/>)).not.toContain('https://calendar.google.com/')
 })
 it('renders only provided gift suggestions; empty or hidden lists have no guest section',()=>{
  expect(renderToStaticMarkup(<Gifts data={initial} disabled={false} act={act}/>)).toBe('')
  const data={...initial,gifts:[{id:'gift',name:'Sugestão de teste',description:'Detalhe do produto',price_cents:2500,product_url:'https://example.invalid/gift'}]}
  const html=renderToStaticMarkup(<Gifts data={data} disabled={false} act={act}/>)
  expect(html).toContain('Sugestões de presentes')
  expect(html).toContain('Sugestão de teste')
  expect(html).toContain('Detalhe do produto')
  expect(html).toContain('https://example.invalid/gift')
  expect(html).not.toContain('Reservar sugestão')
 })
 it('identifies the private inbox destination and indicates a persisted guest message',()=>{
  const data={...initial,message:'Recado de teste'}
  const html=renderToStaticMarkup(<GuestMessage data={data} message={data.message} setMessage={()=>{}} disabled={false} preview={false} isDemo={false} act={act}/>)
  expect(html).toContain('painel privado de Ana')
  expect(html).toContain('Seu recado já está salvo no painel do organizador.')
  expect(html).toContain('Atualizar recado')
  expect(html).toContain('não é enviado por WhatsApp nem e-mail')
 })
})
