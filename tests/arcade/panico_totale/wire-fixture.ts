import { arcadeGame } from '../../../src/arcade/core/round.ts'
import { definition } from '../../../src/arcade/panico_totale/index.ts'

export const game = arcadeGame(definition)

// First Riempi, then Acchiappa with eggs in the right lane, then Non toccare.
export const integer = (max: number) => (max === 10 || max === 9 ? 5 : max === 3 ? 2 : 0)
