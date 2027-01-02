import {useState} from 'react'
import {parseBatch} from './batch'
import type {Guest} from './model'

export function Batch({guests,busy,dirty,save}:{guests:Guest[];busy:boolean;dirty:(value:boolean)=>void;save:(rows:{name:string;max_companions:number}[])=>Promise<number|null>}){
 const [text,setText]=useState(''),[notice,setNotice]=useState('')
 const rows=parseBatch(text,guests.map(g=>g.name))
 const valid=rows.filter(r=>!r.error)
 const invalid=rows.some(r=>r.error&&!r.error.startsWith('Duplicado'))
 return <div className="batch">
  <label>Lista de convidados
   <textarea disabled={busy} value={text} onChange={e=>{setText(e.target.value);dirty(!!e.target.value.trim());setNotice('')}} placeholder={'Ana Souza\nPedro Lima; 2\nCarla Silva; 1'}/>
  </label>
  <p>Um nome por linha. Use ponto e vírgula para indicar acompanhantes ou cole duas colunas de uma planilha. Sem quantidade, o convite é individual.</p>
  {rows.length>0&&<>
   <strong>{valid.length} para cadastrar · {rows.length-valid.length} para revisar</strong>
   <ol>{rows.map(r=><li key={r.line}><span>{r.line}. {r.name}</span><small>{r.error||('Acompanhantes: '+r.max_companions)}</small></li>)}</ol>
   {rows.some(r=>r.error.startsWith('Duplicado'))&&<p>Nomes repetidos ou já cadastrados serão ignorados. Para homônimos, acrescente um sobrenome diferente.</p>}
   {rows.length>200&&<p role="alert">Divida em listas de até 200 linhas.</p>}
   <button className="primary" disabled={busy||invalid||!valid.length||rows.length>200} onClick={async()=>{
    const n=await save(valid.map(({name,max_companions})=>({name,max_companions})))
    if(n!==null){dirty(false);setText('');setNotice(n+' cadastrado(s). Nenhum convite foi enviado.')}
   }}>Cadastrar lista ({valid.length})</button>
  </>}
  {notice&&<p role="status">{notice}</p>}
 </div>
}
