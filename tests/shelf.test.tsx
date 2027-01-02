import {it,expect} from 'vitest'
import {renderToStaticMarkup} from 'react-dom/server'
import {bookList,shelfData,Shelf} from '../src/invitation/Shelf'
it('preserves the personal message and renders all nine Brazilian covers in order',()=>{
 const data=shelfData(['Só sugestões','Na minha lista de leitura',...bookList,'Com carinho'].join('\n'))!
 expect(data.ids).toEqual([0,1,2,3,4,5,6,7,8])
 const html=renderToStaticMarkup(<Shelf {...data}/>)
 expect(html.match(/<img /g)).toHaveLength(9)
 expect(html).toContain('Só sugestões')
 expect(html).toContain('Com carinho')
 expect(shelfData('Outro livro')).toBeNull()
})
