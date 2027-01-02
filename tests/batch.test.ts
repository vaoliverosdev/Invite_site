import {expect,it} from 'vitest'
import {parseBatch} from '../src/batch'
it('accepts pasted columns, trims blanks and omits duplicate names',()=>{
 const r=parseBatch(' Ana  Lima \r\nBruno; 2\n\nCARLA\t10\nBruno\nDani, 1',['ana lima'])
 expect(r.filter(i=>!i.error).map(i=>i.max_companions)).toEqual([2,10,1])
 expect(r.filter(i=>i.error)).toHaveLength(2)
 expect(parseBatch('João',[])[0].max_companions).toBe(0)
})
it('blocks bad quantities and missing names',()=>{
 expect(parseBatch('a;11\nb;-1\nc;1.5\n;2\nd;um',[]).every(i=>i.error)).toBe(true)
})
