import {expect,it,vi,afterEach} from 'vitest'
import {inviteLink} from '../src/model'
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs()})
it('uses the notebook network only in mobile development',()=>{
  vi.stubGlobal('location',{origin:'http://localhost:5173',pathname:'/convite/'})
  vi.stubEnv('VITE_MOBILE_ORIGIN','http://192.168.1.5:5173')
  expect(inviteLink('abc')).toBe('http://192.168.1.5:5173/convite/#t=abc')
  vi.stubEnv('DEV',false)
  expect(inviteLink('abc')).toBe('http://localhost:5173/convite/#t=abc')
})
