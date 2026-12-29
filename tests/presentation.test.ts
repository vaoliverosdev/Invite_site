import {describe,it,expect} from 'vitest'
import {coverDate,romanAge} from '../src/invitation/presentation'

describe('Chapter presentation',()=>{
  it('uses the configured age, not a fixed birthday',()=>{
    expect(romanAge(19)).toBe('XIX')
    expect(romanAge(18)).toBe('XVIII')
    expect(romanAge(94)).toBe('XCIV')
    expect(romanAge(150)).toBe('CL')
    expect(romanAge(null)).toBeNull()
    expect(romanAge(0)).toBeNull()
    expect(romanAge(151)).toBeNull()
  })
  it('shows an honest local date and handles draft events',()=>{
    expect(coverDate(null,'America/Sao_Paulo')).toBe('Data a definir')
    expect(coverDate('2027-01-15T01:00:00.000Z','America/Sao_Paulo')).toBe('14 de janeiro de 2027')
  })
})
