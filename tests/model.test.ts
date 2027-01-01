import {describe,it,expect} from 'vitest'
import {totals,csvCell,safeUrl,dateIso,dateInput,type Guest} from '../src/model'
describe('Helpers',()=>{it('counts active people separately',()=>{const guests=[{active:true,rsvp_status:'confirmed',companions:2},{active:true,rsvp_status:'pending',companions:0},{active:false,rsvp_status:'confirmed',companions:1}] as Guest[];expect(totals(guests)).toEqual({total:2,confirmed:1,declined:0,pending:1,people:3})});it('blocks executable links and CSV formula injection',()=>{expect(safeUrl('javascript:alert(1)')).toBe(null);expect(safeUrl('https://example.com')).toBe('https://example.com/');expect(csvCell('=SUM(A1)')).toBe('"\'=SUM(A1)"')});it('converts Brasilia datetime',()=>{expect(dateIso('2027-01-15T19:00')).toBe('2027-01-15T22:00:00.000Z');expect(dateInput('2027-01-15T22:00:00.000Z')).toBe('2027-01-15T19:00')})})

import {inviteShareText,googleCalendarUrl,type Invitation} from '../src/model'
it('builds a personal share message with exactly the individual link',()=>{const link='https://example.invalid/#t=test-only';const text=inviteShareText('Pessoa de teste','Anfitrião',link);expect(text).toContain('Pessoa de teste');expect(text).toContain('Anfitrião');expect(text.split(link)).toHaveLength(2)})

describe('Google Agenda template',()=>{
 const event:Invitation['event']={title:'Aniversário de teste',host_name:'Organizador fictício',age:null,description:'Descrição da festa',venue:'Local de teste, Blumenau',map_url:null,instructions:'Cada um paga seu próprio rodízio.',start_at:'2027-01-11T22:00:00Z',end_at:'2027-01-12T00:30:00Z',rsvp_deadline_at:null,timezone:'America/Sao_Paulo',theme:'midnight',reservations_enabled:false}
 it('prefills title, UTC dates, timezone, location and notes without a guest token',()=>{
  const url=new URL(googleCalendarUrl(event)!)
  expect(url.origin).toBe('https://calendar.google.com')
  expect(url.pathname).toBe('/calendar/r/eventedit')
  expect(url.searchParams.get('action')).toBe('TEMPLATE')
  expect(url.searchParams.get('dates')).toBe('20270111T220000Z/20270112T003000Z')
  expect(url.searchParams.get('stz')).toBe(event.timezone)
  expect(url.searchParams.get('etz')).toBe(event.timezone)
  expect(url.searchParams.get('text')).toBe(event.title)
  expect(url.searchParams.get('location')).toBe(event.venue)
  expect(url.searchParams.get('details')).toContain(event.instructions)
  expect(url.searchParams.get('details')).toContain(event.description)
  expect(url.hash).toBe('')
 })
 it('falls back to two hours only when the end is missing; omits invalid or missing starts',()=>{
  expect(new URL(googleCalendarUrl({...event,end_at:null})!).searchParams.get('dates')).toBe('20270111T220000Z/20270112T000000Z')
  expect(googleCalendarUrl({...event,start_at:null})).toBeNull()
  expect(googleCalendarUrl({...event,start_at:'invalid'})).toBeNull()
 })
})
