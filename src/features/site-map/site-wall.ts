import type { Pt } from "./site-types"

/**
 * The park's perimeter wall and entrance, shared by the flat plan and the 3D
 * scene so both draw the same wall with the same opening.
 */

/** Half the width of the entrance opening (the road through it is 12). */
export const GATE_HALF = 30
/** Gate pillars stand just outside the opening, this far from its centre. */
export const GATE_PILLAR = GATE_HALF + 4.5
/** Gate pillar width; the wall runs end inside the pillars. */
export const GATE_PILLAR_W = 8
/** Height of the gate pillars, and width of the name board between them. */
export const GATE_TOP = 40
export const GATE_SIGN_W = 2 * GATE_PILLAR - GATE_PILLAR_W
const PIER_SPACING = 34

/** The part of segment a→b inside the circle (c, r), as [t0, t1] in 0–1. */
function circleSpan(a: Pt, b: Pt, c: Pt, r: number): [number, number] | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const fx = a.x - c.x
  const fy = a.y - c.y
  const A = dx * dx + dy * dy
  if (A === 0) return null
  const B = 2 * (fx * dx + fy * dy)
  const C = fx * fx + fy * fy - r * r
  const disc = B * B - 4 * A * C
  if (disc <= 0) return null
  const s = Math.sqrt(disc)
  const t0 = (-B - s) / (2 * A)
  const t1 = (-B + s) / (2 * A)
  if (t1 <= 0 || t0 >= 1) return null
  return [Math.max(0, t0), Math.min(1, t1)]
}

const lerp = (a: Pt, b: Pt, t: number): Pt => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})

/**
 * The wall as open runs: the closed park boundary with the entrance cut out,
 * ending inside the gate pillars. Without a gate on the boundary it stays one
 * closed loop (first point repeated at the end).
 */
export function wallRuns(boundary: Pt[], gate: Pt): Pt[][] {
  const n = boundary.length
  const half = GATE_PILLAR - 1
  const runs: Pt[][] = []
  let cur: Pt[] = []
  let cut = false
  for (let i = 0; i < n; i++) {
    const a = boundary[i]
    const b = boundary[(i + 1) % n]
    const span = circleSpan(a, b, gate, half)
    if (!span) {
      if (!cur.length) cur.push(a)
      cur.push(b)
      continue
    }
    cut = true
    if (span[0] > 0) {
      if (!cur.length) cur.push(a)
      cur.push(lerp(a, b, span[0]))
    }
    if (cur.length > 1) runs.push(cur)
    cur = span[1] < 1 ? [lerp(a, b, span[1]), b] : []
  }
  if (cur.length > 1) runs.push(cur)
  if (!cut) return [[...boundary, boundary[0]]]
  // The walk began mid-wall at boundary[0]: rejoin the run it split.
  const first = runs[0]
  const last = runs[runs.length - 1]
  if (runs.length > 1 && first[0] === boundary[0] && last.at(-1) === first[0])
    runs.splice(0, 1, [...runs.pop()!, ...first.slice(1)])
  return runs
}

/**
 * Small piers along the wall, evenly spaced on each run, leaving the gate
 * pillars on their own.
 */
export function wallPiers(runs: Pt[][], gate: Pt): Pt[] {
  const piers: Pt[] = []
  for (const run of runs) {
    const lens = [0]
    for (let i = 1; i < run.length; i++)
      lens.push(
        lens[i - 1] +
          Math.hypot(run[i].x - run[i - 1].x, run[i].y - run[i - 1].y)
      )
    const total = lens[lens.length - 1]
    const count = Math.max(1, Math.round(total / PIER_SPACING))
    // A closed loop ends where it starts: one pier there, not two.
    const last = run[0] === run[run.length - 1] ? count - 1 : count
    let seg = 1
    for (let k = 0; k <= last; k++) {
      const d = (k / count) * total
      while (seg < run.length - 1 && lens[seg] < d) seg++
      const span = lens[seg] - lens[seg - 1] || 1
      const p = lerp(run[seg - 1], run[seg], (d - lens[seg - 1]) / span)
      if (Math.hypot(p.x - gate.x, p.y - gate.y) > GATE_PILLAR + 8)
        piers.push(p)
    }
  }
  return piers
}
