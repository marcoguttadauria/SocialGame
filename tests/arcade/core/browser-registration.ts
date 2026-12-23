import { arcadeTestGames, registerArcadePresentation } from '../../../web/arcade/core/presentation.ts'
import { presentation } from './presentation.ts'

registerArcadePresentation('arcade_f0', presentation)
arcadeTestGames.push(['arcade_f0', 'Prova arcade'])
