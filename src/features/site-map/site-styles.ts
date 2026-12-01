import {
  clamp,
  LABEL_SPACE,
  roundedRectPts,
  type SectionDraft,
} from "./site-sections"
import type {
  Feature,
  Line,
  MapStyle,
  Plaza,
  Pt,
  Rect,
  SiteLabel,
} from "./site-types"

/** What a layout style decides; `buildSitePlan` turns it into a full plan. */
export interface Arrangement {
  beds: { draft: SectionDraft; x: number; y: number }[]
  roads: Line[]
  walks: Line[]
  water: Pt[][]
  islands: Pt[][]
  plazas: Plaza[]
  features: Feature[]
  carParks: Rect[]
  boundary: Pt[]
  gate: Pt
  /** Centre lines to line with formal rows of trees. */
  avenues: Pt[][]
  /** Share of random tree spots kept inside / outside the wall. */
  treeDensity: { inside: number; outside: number }
  labels: SiteLabel[]
}

export interface StyleInput {
  drafts: SectionDraft[]
  /** Width ÷ height the park should aim for (landscape ≈ 1.5, phone ≈ 0.8). */
  targetAspect: number
  rnd: () => number
}

const ROAD = 12
const COL_GAP = 40
const ROW_GAP = 46

export const avgWidth = (drafts: SectionDraft[]) =>
  drafts.length ? drafts.reduce((s, d) => s + d.w, 0) / drafts.length : 120

/** Picks a column count whose plan is closest to the target shape. */
export function pickColumns(
  n: number,
  options: number[],
  aspectFor: (cols: number) => number,
  target: number
): number {
  let best = options[0]
  let bestScore = Infinity
  for (const cols of options) {
    const score = Math.abs(Math.log(aspectFor(cols) / target))
    if (score < bestScore - 0.05) {
      best = cols
      bestScore = score
    }
  }
  return Math.min(best, Math.max(1, n))
}

/** Column widths / row heights of a row-major grid of drafts. */
export function gridSizes(drafts: SectionDraft[], cols: number) {
  const rows = Math.max(1, Math.ceil(drafts.length / cols))
  const pick = (test: (i: number) => boolean, key: "w" | "h") =>
    Math.max(0, ...drafts.filter((_, i) => test(i)).map((d) => d[key]))
  return {
    rows,
    colW: Array.from({ length: cols }, (_, c) =>
      pick((i) => i % cols === c, "w")
    ),
    rowH: Array.from({ length: rows }, (_, r) =>
      pick((i) => Math.floor(i / cols) === r, "h")
    ),
  }
}

const roundRect = (rect: Rect, pad: number, maxR: number) => {
  const r = {
    x: rect.x - pad,
    y: rect.y - pad,
    w: rect.w + pad * 2,
    h: rect.h + pad * 2,
  }
  return { ...r, r: Math.min(maxR, Math.min(r.w, r.h) * 0.32) }
}

/**
 * Formal memorial park: sections either side of a main avenue, a chapel
 * roundabout at the centre, a perimeter loop road and two car parks.
 */
function chapel({ drafts, targetAspect }: StyleInput): Arrangement {
  const avgW = avgWidth(drafts)
  const plazaR = clamp(avgW * 0.3, 42, 72)
  const plazaOuter = plazaR + ROAD / 2 + 6
  const plazaBand = plazaOuter * 2 + 30
  const avenue = clamp(avgW * 0.35, 70, 110)
  const half = Math.ceil(drafts.length / 2)

  const layoutFor = (perSide: number) => {
    const cols = drafts.length <= 1 ? 1 : perSide * 2
    const g = gridSizes(drafts, cols)
    const plazaAfter = Math.ceil(g.rows / 2)
    const width =
      g.colW.reduce((s, w) => s + w, 0) +
      Math.max(0, cols - 2) * COL_GAP +
      (cols > 1 ? avenue : 0)
    const gaps = g.rows - 1 - (plazaAfter < g.rows ? 1 : 0)
    const height =
      g.rowH.reduce((s, h) => s + h + LABEL_SPACE, 0) +
      gaps * ROW_GAP +
      plazaBand
    return { ...g, cols, perSide, plazaAfter, aspect: width / height }
  }
  const options = Array.from({ length: Math.max(1, half) }, (_, i) => i + 1)
  const perSide = pickColumns(
    half || 1,
    options,
    (p) => layoutFor(p).aspect,
    targetAspect
  )
  const { cols, rows, colW, rowH, plazaAfter } = layoutFor(perSide)

  const colX: number[] = []
  const walks: Line[] = []
  const colPathX: number[] = []
  if (cols === 1) colX[0] = -colW[0] / 2
  else {
    let x = avenue / 2
    for (let c = perSide; c < cols; c++) {
      colX[c] = x
      x += colW[c] + COL_GAP
      if (c < cols - 1) colPathX.push(x - COL_GAP / 2)
    }
    x = -avenue / 2
    for (let c = perSide - 1; c >= 0; c--) {
      colX[c] = x - colW[c]
      x = colX[c] - COL_GAP
      if (c > 0) colPathX.push(x + COL_GAP / 2)
    }
  }
  const rowTop: number[] = []
  const rowPathY: number[] = []
  let plazaY = 0
  let y = 0
  for (let r = 0; r < rows; r++) {
    if (r > 0) {
      if (r === plazaAfter) {
        plazaY = y + plazaBand / 2
        y += plazaBand
      } else {
        rowPathY.push(y + ROW_GAP / 2)
        y += ROW_GAP
      }
    }
    rowTop[r] = y + LABEL_SPACE
    y += LABEL_SPACE + rowH[r]
  }
  if (plazaAfter >= rows) {
    plazaY = y + plazaBand / 2
    y += plazaBand
  }
  const beds = drafts.map((draft, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    const x =
      cols === 1
        ? -draft.w / 2
        : col < perSide
          ? colX[col] + colW[col] - draft.w
          : colX[col]
    const by =
      row < plazaAfter ? rowTop[row] + rowH[row] - draft.h : rowTop[row]
    return { draft, x, y: by }
  })

  const xs = beds.flatMap((b) => [b.x, b.x + b.draft.w])
  const minX = Math.min(-plazaOuter - 24, ...xs)
  const maxX = Math.max(plazaOuter + 24, ...xs)
  const core: Rect = { x: minX, y: 0, w: maxX - minX, h: y }
  const loop = roundRect(core, 58, 120)
  const walk = roundRect(core, 30, Math.max(8, loop.r - 28))
  const loopBottom = loop.y + loop.h
  const gate = { x: 0, y: loopBottom + 78 }
  const P = { x: 0, y: plazaY }

  walks.push({ pts: roundedRectPts(walk, walk.r), closed: true, width: 6 })
  for (const py of rowPathY)
    walks.push({
      pts: [
        { x: walk.x, y: py },
        { x: walk.x + walk.w, y: py },
      ],
      width: 8,
    })
  for (const px of colPathX)
    walks.push({
      pts: [
        { x: px, y: walk.y },
        { x: px, y: walk.y + walk.h },
      ],
      width: 8,
    })

  const roads: Line[] = [
    {
      pts: roundedRectPts(loop, loop.r),
      closed: true,
      width: ROAD,
      dashed: true,
    },
    {
      pts: [
        { x: 0, y: P.y + plazaR },
        { x: 0, y: gate.y + 60 },
      ],
      width: ROAD + 1,
      dashed: true,
    },
    {
      pts: [
        { x: loop.x, y: P.y },
        { x: -plazaR, y: P.y },
      ],
      width: ROAD + 1,
      dashed: true,
    },
    {
      pts: [
        { x: plazaR, y: P.y },
        { x: loop.x + loop.w, y: P.y },
      ],
      width: ROAD + 1,
      dashed: true,
    },
    { pts: circlePts(P.x, P.y, plazaR, 40), closed: true, width: ROAD + 1 },
  ]
  if (cols > 1)
    roads.push({
      pts: [
        { x: 0, y: loop.y },
        { x: 0, y: P.y - plazaR },
      ],
      width: ROAD + 1,
      dashed: true,
    })
  const s = plazaR / 72
  const wallRect = {
    x: loop.x - 30,
    y: loop.y - 30,
    w: loop.w + 60,
    h: gate.y - (loop.y - 30),
  }

  return {
    beds,
    roads,
    walks,
    water: [],
    islands: [],
    plazas: [
      { x: P.x, y: P.y, r: 64 * s, surface: "lawn" },
      { x: P.x, y: P.y, r: 50 * s, surface: "gravel" },
    ],
    features: [{ kind: "chapel", x: P.x, y: P.y, scale: s }],
    carParks: [
      { x: -172, y: loopBottom + 16, w: 100, h: 46 },
      { x: 72, y: loopBottom + 16, w: 100, h: 46 },
    ],
    boundary: roundedRectPts(wallRect, loop.r + 30),
    gate,
    avenues: [
      [
        { x: 0, y: cols > 1 ? loop.y : P.y },
        { x: 0, y: loopBottom },
      ],
      [
        { x: loop.x, y: P.y },
        { x: loop.x + loop.w, y: P.y },
      ],
    ],
    treeDensity: { inside: 0.65, outside: 1 },
    labels: [
      {
        x: P.x,
        y: P.y - plazaR - 20,
        text: "Chapel",
        tone: "#7c2e1f",
        at: { x: P.x, y: P.y + 44 * s, h: 86 * s },
      },
    ],
  }
}

export function circlePts(cx: number, cy: number, r: number, steps = 40): Pt[] {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }
  })
}

export const formalStyles: Partial<
  Record<MapStyle, (input: StyleInput) => Arrangement>
> = { chapel }
