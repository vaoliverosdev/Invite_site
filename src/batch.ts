const clean=(s:string)=>s.trim().replace(/\s+/g,' ')
export function parseBatch(text:string,names:string[]){
 const seen=new Set(names.map(n=>clean(n).toLowerCase()))
 return text.split(/\r?\n/).flatMap((raw,index)=>{
  if(!raw.trim())return []
  const parts=raw.trim().split(/[;\t]|,(?=\s*[+-]?\d+\s*$)/)
  const name=clean(parts[0]), amount=parts[1]?.trim()??'0'
  const key=name.toLowerCase()
  const error=!name||name.length>120?'Confira o nome':parts.length>2||!/^(10|[0-9])$/.test(amount)?'Use 0 a 10 acompanhantes':seen.has(key)?'Duplicado · ignorado':''
  if(!error)seen.add(key)
  return [{name,max_companions:Number(amount),line:index+1,error}]
 })
}
