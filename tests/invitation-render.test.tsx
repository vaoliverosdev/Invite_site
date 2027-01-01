import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {describe,it,expect} from 'vitest'
import {InvitationView, RSVP} from '../src/invitation/InvitationView'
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
