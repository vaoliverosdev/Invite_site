import {networkInterfaces} from 'node:os'
import {createServer} from 'vite'

const ips = [...new Set(Object.values(networkInterfaces()).flat().filter(x =>
  x && !x.internal && x.family === 'IPv4' &&
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address)
).map(x => x.address))]
const ip = process.argv[2] || (ips.length === 1 ? ips[0] : '')
if (!ips.includes(ip)) {
  console.error('Selecione o IPv4 do Wi-Fi deste notebook. IPs locais:', ips.join(', ') || 'nenhum')
  console.error('Confira o Wi-Fi e execute npm run celular -- IP_DO_WIFI')
  process.exit(1)
}
const origin = 'http://' + ip + ':5173'
const server = await createServer({
  define: {'import.meta.env.VITE_MOBILE_ORIGIN': JSON.stringify(origin)},
  server: {host:'0.0.0.0', port:5173, strictPort:true}
})
try {
  await server.listen()
  console.log('No celular, teste primeiro:', origin + '/#demo')
  console.log('Painel no notebook: http://localhost:5173/#admin')
  console.log('Links individuais usarão', origin, '— use apenas em Wi-Fi privado.')
} catch (error) {
  console.error(error.message)
  console.error('Se a porta 5173 estiver ocupada, encerre o Vite anterior com Ctrl+C.')
  await server.close()
  process.exitCode = 1
}
