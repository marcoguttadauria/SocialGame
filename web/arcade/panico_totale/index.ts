import type { ArcadePresentation } from '../core/presentation.ts'
import { mountController } from './controller.ts'
import { mountScreen } from './screen.ts'
import './style.css'

export const presentation: ArcadePresentation = {
  guide: {
    activity: '10 prove a tempo',
    duration: '54 s',
    instructions:
      'Leggi il comando sullo schermo o sul telefono. Tocca, trascina o tieni premuto quando la prova lo chiede. Puoi usare i pulsanti con le frecce al posto dei trascinamenti. In «Riempi» puoi anche toccare una volta per iniziare la tenuta e una seconda per lasciarla. Se leggi «Non toccare», lascia stare il pulsante fino allo stacco.',
    scoring: 'Ogni prova riuscita vale 30 punti. Puoi conquistarne fino a 300.',
  },
  art: { color: '#d9ff72', symbol: '✷' },
  mountScreen,
  mountController,
}
