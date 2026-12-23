export interface ArenaDisc {
  x: number
  y: number
  vx: number
  vy: number
  readonly radius: number
}

export function limitArenaSpeed(disc: ArenaDisc, maxSpeed: number) {
  const speed = Math.hypot(disc.vx, disc.vy)
  if (speed <= maxSpeed) return
  const scale = maxSpeed / speed
  disc.vx *= scale
  disc.vy *= scale
}

// Pass the first participant in stable roster order as a. Returns the applied impulse.
export function resolveArenaDiscs(a: ArenaDisc, b: ArenaDisc, restitution: number) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const distance = Math.hypot(dx, dy)
  const penetration = a.radius + b.radius - distance
  if (penetration <= 0) return 0

  const nx = distance === 0 ? 1 : dx / distance
  const ny = distance === 0 ? 0 : dy / distance
  const half = penetration / 2
  a.x -= half * nx
  a.y -= half * ny
  b.x += half * nx
  b.y += half * ny

  const closingSpeed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
  if (closingSpeed <= 0) return 0
  const impulse = ((1 + restitution) * closingSpeed) / 2
  a.vx -= impulse * nx
  a.vy -= impulse * ny
  b.vx += impulse * nx
  b.vy += impulse * ny
  return impulse
}

interface DiscMotion<Disc extends ArenaDisc> {
  restitution: number
  maxSpeed: number
  onImpact?(a: Disc, b: Disc, impulse: number): void
}

// Use positive radii and a finite speed limit. Resolve contacts in stable roster order.
// Games apply their own forces before this step and their own boundaries afterward.
export function advanceArenaDiscs<Disc extends ArenaDisc>(
  discs: readonly Disc[],
  seconds: number,
  motion: DiscMotion<Disc>,
) {
  if (!discs.length) return
  const smallestRadius = Math.min(...discs.map(({ radius }) => radius))
  const substeps =
    discs.length > 1 ? Math.max(1, Math.ceil((seconds * motion.maxSpeed) / smallestRadius)) : 1
  const interval = seconds / substeps
  for (let step = 0; step < substeps; step++) {
    for (const disc of discs) {
      limitArenaSpeed(disc, motion.maxSpeed)
      disc.x += disc.vx * interval
      disc.y += disc.vy * interval
    }
    for (let i = 0; i < discs.length; i++) {
      for (let j = i + 1; j < discs.length; j++) {
        const impulse = resolveArenaDiscs(discs[i], discs[j], motion.restitution)
        if (impulse > 0) motion.onImpact?.(discs[i], discs[j], impulse)
      }
    }
  }
  for (const disc of discs) limitArenaSpeed(disc, motion.maxSpeed)
}
