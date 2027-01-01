import {afterEach,expect,it,vi} from 'vitest'
vi.mock('@supabase/supabase-js',()=>({createClient:()=>({})}))
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.resetModules()})
async function request(response:Response){
 vi.stubEnv('VITE_SUPABASE_URL','https://qa.supabase.co')
 vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY','test')
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response))
 return (await import('../src/api')).edge({action:'issue'})
}
it('does not share missing or malformed invitation links',async()=>{
 await expect(request(Response.json({token:'missing'}))).rejects.toThrow('Resposta incompleta')
})
it('accepts a complete invitation link',async()=>{
 const token='x'.repeat(43)
 await expect(request(Response.json({token}))).resolves.toEqual({token})
})
it('reports server errors without treating them as successes',async()=>{
 await expect(request(Response.json({error:'Prazo encerrado'},{status:422}))).rejects.toMatchObject({status:422})
})
