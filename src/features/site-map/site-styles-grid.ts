import { LABEL_SPACE, roundedRectPts } from "./site-sections"
import {
  gridSizes,
  pickColumns,
  type Arrangement,
  type StyleInput,
} from "./site-styles"
import type { Feature, Line, MapStyle, Rect, SiteLabel } from "./site-types"

/**
 * Municipal grid: tightly packed sections on straight lanes inside a walled
 * rectangle, apartment-niche walls down both sides and a small chapel by the
 * gate. Few trees inside, like a busy public cemetery.
 */
function grid({ drafts, targetAspect }: StyleInput): Arrangement {
  const LANE = 30
  const n = Math.max(1, drafts.length)
  const aspectFor = (cols: number) => {
    const g = gridSizes(drafts, cols)
    const w = g.colW.reduce((s, v) => s + v, 0) + (cols - 1) * LANE + 120
    const h =
      g.rowH.reduce((s, v) => s + v + LABEL_SPACE, 0) +
      (g.rows - 1) * LANE +
      150
    return w / h
  }
  const cols = pickColumns(
    n,
    Array.from({ length: n }, (_, i) => i + 1),
    aspectFor,
    targetAspect
  )
  const { rows, colW, rowH } = gridSizes(drafts, cols)
  const totalW = colW.reduce((s, v) => s + v, 0) + (cols - 1) * LANE
  const colX: number[] = []
  let x = -totalW / 2
  for (let c = 0; c < cols; c++) {
    colX[c] = x
    x += colW[c] + LANE
  }
  const rowY: number[] = []
  let y = 0
  for (let r = 0; r < rows; r++) {
    rowY[r] = y + LABEL_SPACE
    y += LABEL_SPACE + rowH[r] + LANE
  }
  const coreH = y - LANE
  const beds = drafts.map((draft, i) => ({
    draft,
    x: colX[i % cols] + (colW[i % cols] - draft.w) / 2,
    y: rowY[Math.floor(i / cols)],
  }))
  const core: Rect = { x: -totalW / 2, y: 0, w: totalW, h: coreH }
  const ring: Rect = {
    x: core.x - 22,
    y: core.y - 8,
    w: core.w + 44,
    h: core.h + 30,
  }
  const roads: Line[] = [
    { pts: roundedRectPts(ring, 6, 2), closed: true, width: 11 },
  ]
  for (let c = 1; c < cols; c++) {
    const lx = colX[c] - LANE / 2
    roads.push({
      pts: [
        { x: lx, y: ring.y },
        { x: lx, y: ring.y + ring.h },
      ],
      width: 9,
    })
  }
  for (let r = 1; r < rows; r++) {
    const ly = rowY[r] - LABEL_SPACE - LANE / 2
    roads.push({
      pts: [
        { x: ring.x, y: ly },
        { x: ring.x + ring.w, y: ly },
      ],
      width: 9,
    })
  }
  const ringBottom = ring.y + ring.h
  const chapelY = ringBottom + 64
  const gate = { x: 0, y: ringBottom + 128 }
  roads.push({
    pts: [
      { x: 0, y: ringBottom },
      { x: 0, y: gate.y + 60 },
    ],
    width: 12,
    dashed: true,
  })

  // Niche walls along both long sides, in runs with gaps for access.
  const features: Feature[] = []
  const labels: SiteLabel[] = []
  const run = 110
  for (const side of [-1, 1]) {
    const nx = side < 0 ? ring.x - 40 : ring.x + ring.w + 22
    for (let ny = ring.y; ny < ringBottom - 30; ny += run + 22) {
      features.push({
        kind: "niches",
        x: nx,
        y: ny,
        w: 18,
        h: Math.min(run, ringBottom - ny),
        vertical: true,
      })
    }
  }
  if (features.length) {
    labels.push({
      x: ring.x - 31,
      y: ring.y - 18,
      text: "Apartment niches",
      tone: "#5b4636",
      at: { x: ring.x - 31, y: ring.y + 10, h: 22 },
    })
  }
  features.push({ kind: "chapel", x: -90, y: chapelY, scale: 0.5 })
  labels.push({
    x: -90,
    y: chapelY - 46,
    text: "Chapel",
    tone: "#7c2e1f",
    at: { x: -90, y: chapelY + 22, h: 44 },
  })

  const wallRect = {
    x: ring.x - 64,
    y: ring.y - 40,
    w: ring.w + 128,
    h: gate.y - (ring.y - 40),
  }
  return {
    beds,
    roads,
    walks: [],
    water: [],
    islands: [],
    plazas: [{ x: -90, y: chapelY, r: 44, surface: "paving" }],
    features,
    carParks: [{ x: 26, y: ringBottom + 40, w: 100, h: 46 }],
    boundary: roundedRectPts(wallRect, 8, 2),
    gate,
    avenues: [
      [
        { x: 0, y: ringBottom },
        { x: 0, y: gate.y },
      ],
    ],
    treeDensity: { inside: 0.1, outside: 0.8 },
    labels,
  }
}

export const gridStyles: Partial<
  Record<MapStyle, (input: StyleInput) => Arrangement>
> = { grid }
