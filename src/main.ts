import { serve } from './server.ts'

const server = await serve(Number(process.env.PORT ?? 3000))
console.log('ZeroChiacchiere · Schermo host  ' + server.hostUrl)
console.log('Telefoni sulla stessa rete  ' + server.joinUrl)
console.log('Per l’hotspot seleziona “Rete del Mac” nella lobby.')
process.once('SIGINT', server.close)
process.once('SIGTERM', server.close)
