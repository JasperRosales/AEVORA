import type { PlotCategory, PlotStatus } from "@/types/domain"

/**
 * Pure layout engine for the aerial site plan. It turns database plots
 * (section + row + column) into world coordinates: each section becomes a
 * gravel bed with lawn blocks, sections sit in two columns either side of a
 * main avenue, and a chapel roundabout sits on the avenue at the middle of the
 * park. Nothing here touches the DOM, so it is cheap to memoise and test.
 */

/** A plot as the map needs it — adapted from staff or client-portal rows. */
export interface SitePlot {
  id: string
  /** Full plot number, e.g. "A-101". */
  label: string
  section: string
  row: number
  column: number
  status: PlotStatus
  category: PlotCategory
  groupName?: string
  /** Who the plot is held for (staff data only); searchable. */
  holder?: string
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface PlacedPlot extends SitePlot {
  x: number
  y: number
}

export interface SectionGeom {
  name: string
  bed: Rect
  lawns: Rect[]
  labelX: number
  labelY: number
  count: number
}

export interface SiteLayout {
  /** Changes only when the park's shape changes (not on status edits). */
  key: string
  plots: PlacedPlot[]
  byId: Map<string, PlacedPlot>
  sections: SectionGeom[]
  /** Perimeter loop road (centre line) and its corner radius. */
  loop: Rect & { r: number }
  /** Inner gravel walk just inside the loop road. */
  walk: Rect & { r: number }
  /** Chapel roundabout: centre and road radius. */
  plaza: { x: number; y: number; r: number }
  /** True when the avenue continues above the plaza (two-column parks). */
  avenueAbove: boolean
  /** Y of the gravel paths that run between section rows. */
  rowPaths: number[]
  /** X of the gravel paths between section columns on the same side. */
  colPaths: number[]
  /** Core area spanned by the sections (used for the gravel row paths). */
  core: Rect
  /** Main gate, on the avenue below the loop road. */
  gate: { x: number; y: number }
  /** Area the "home" view frames. */
  bounds: Rect
}

export const PW = 12
export const PH = 14
const GAP = 2
const BLOCK_GAP = 14
const BED_PAD = 9
const LABEL_SPACE = 34
const ROW_GAP = 46
export const ROAD_W = 12
const COL_GAP = 40

const collator = new Intl.Collator(undefined, { numeric: true })
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

/**
 * Splits `n` cells into lawn blocks of about five, like the surveyed blocks on
 * the site plan, and returns each cell's offset plus each block's extent.
 */
function axis(n: number, cell: number) {
  const count = n <= 6 ? 1 : Math.ceil(n / 5)
  const base = Math.floor(n / count)
  const extra = n % count
  const pos: number[] = []
  const blocks: { start: number; len: number }[] = []
  let cursor = 0
  for (let b = 0; b < count; b++) {
    const len = base + (b < extra ? 1 : 0)
    const start = cursor
    for (let j = 0; j < len; j++) {
      pos.push(cursor)
      cursor += cell + GAP
    }
    blocks.push({ start, len: cursor - GAP - start })
    cursor += BLOCK_GAP
  }
  return { pos, blocks, size: Math.max(cell, cursor - BLOCK_GAP - GAP) }
}

interface SectionDraft {
  name: string
  plots: { plot: SitePlot; r: number; c: number }[]
  rows: number
  cols: number
  colAxis: ReturnType<typeof axis>
  rowAxis: ReturnType<typeof axis>
  w: number
  h: number
}

/**
 * Places a section's plots on its own grid. Plots with an invalid or
 * duplicate row/column are not dropped: they go in extra rows below the grid,
 * so every database row stays visible and clickable.
 */
function draftSection(name: string, plots: SitePlot[]): SectionDraft {
  const ordered = [...plots].sort(
    (a, b) =>
      a.row - b.row || a.column - b.column || collator.compare(a.label, b.label)
  )
  const taken = new Set<string>()
  const placed: SectionDraft["plots"] = []
  const overflow: SitePlot[] = []
  for (const plot of ordered) {
    const ok =
      Number.isInteger(plot.row) &&
      Number.isInteger(plot.column) &&
      plot.row >= 1 &&
      plot.column >= 1
    const key = `${plot.row}:${plot.column}`
    if (!ok || taken.has(key)) {
      overflow.push(plot)
      continue
    }
    taken.add(key)
    placed.push({ plot, r: plot.row, c: plot.column })
  }
  let rows = Math.max(0, ...placed.map((p) => p.r))
  let cols = Math.max(0, ...placed.map((p) => p.c))
  if (overflow.length) {
    const width = cols || Math.min(6, overflow.length)
    overflow.forEach((plot, i) => {
      placed.push({
        plot,
        r: rows + 1 + Math.floor(i / width),
        c: (i % width) + 1,
      })
    })
    cols = width
    rows += Math.ceil(overflow.length / width)
  }
  rows = Math.max(1, rows)
  cols = Math.max(1, cols)
  const colAxis = axis(cols, PW)
  const rowAxis = axis(rows, PH)
  return {
    name,
    plots: placed,
    rows,
    cols,
    colAxis,
    rowAxis,
    w: colAxis.size + BED_PAD * 2,
    h: rowAxis.size + BED_PAD * 2,
  }
}

function roundedRect(rect: Rect, pad: number, maxR: number) {
  const out = {
    x: rect.x - pad,
    y: rect.y - pad,
    w: rect.w + pad * 2,
    h: rect.h + pad * 2,
  }
  return { ...out, r: Math.min(maxR, Math.min(out.w, out.h) * 0.32) }
}

interface Grid {
  perSide: number
  cols: number
  rows: number
  colW: number[]
  rowH: number[]
  plazaAfter: number
}

/** Section grid with `perSide` columns either side of the avenue. */
function grid(drafts: SectionDraft[], perSide: number): Grid {
  const cols = drafts.length <= 1 ? 1 : perSide * 2
  const rows = Math.max(1, Math.ceil(drafts.length / cols))
  const pick = (test: (i: number) => boolean, key: "w" | "h") =>
    Math.max(0, ...drafts.filter((_, i) => test(i)).map((d) => d[key]))
  return {
    perSide,
    cols,
    rows,
    colW: Array.from({ length: cols }, (_, c) =>
      pick((i) => i % cols === c, "w")
    ),
    rowH: Array.from({ length: rows }, (_, r) =>
      pick((i) => Math.floor(i / cols) === r, "h")
    ),
    plazaAfter: Math.ceil(rows / 2),
  }
}

function gridAspect(g: Grid, avenue: number, plazaBand: number): number {
  const width =
    g.colW.reduce((s, w) => s + w, 0) +
    Math.max(0, g.cols - 2) * COL_GAP +
    (g.cols > 1 ? avenue : 0)
  const gaps = g.rows - 1 - (g.plazaAfter < g.rows ? 1 : 0)
  const height =
    g.rowH.reduce((s, h) => s + h + LABEL_SPACE, 0) + gaps * ROW_GAP + plazaBand
  return width / height
}

/**
 * Builds the whole park around the given plots. `targetAspect` (width ÷
 * height) steers how many section columns sit either side of the avenue:
 * ~1.5 suits a landscape desktop box, ~0.8 a phone.
 */
export function buildSiteLayout(
  plots: SitePlot[],
  { targetAspect = 1.5 }: { targetAspect?: number } = {}
): SiteLayout {
  const bySection = new Map<string, SitePlot[]>()
  for (const plot of plots) {
    const list = bySection.get(plot.section)
    if (list) list.push(plot)
    else bySection.set(plot.section, [plot])
  }
  const drafts = [...bySection.keys()]
    .sort(collator.compare)
    .map((name) => draftSection(name, bySection.get(name) ?? []))

  const avgW = drafts.length
    ? drafts.reduce((s, d) => s + d.w, 0) / drafts.length
    : 120
  const plazaR = clamp(avgW * 0.3, 42, 72)
  const plazaOuter = plazaR + ROAD_W / 2 + 6
  const plazaBand = plazaOuter * 2 + 30
  const avenue = clamp(avgW * 0.35, 70, 110)

  // Small sections would make a tall, narrow park; add columns either side
  // of the avenue while that brings the plan closer to the target shape.
  let g = grid(drafts, 1)
  for (let perSide = 2; perSide <= Math.ceil(drafts.length / 2); perSide++) {
    const next = grid(drafts, perSide)
    const score = (x: Grid) =>
      Math.abs(Math.log(gridAspect(x, avenue, plazaBand) / targetAspect))
    if (score(next) < score(g) - 0.05) g = next
  }
  const { cols, rows, colW, rowH, plazaAfter, perSide } = g

  const colX: number[] = []
  const colPaths: number[] = []
  if (cols === 1) colX[0] = -colW[0] / 2
  else {
    let x = avenue / 2
    for (let c = perSide; c < cols; c++) {
      colX[c] = x
      x += colW[c] + COL_GAP
      if (c < cols - 1) colPaths.push(x - COL_GAP / 2)
    }
    x = -avenue / 2
    for (let c = perSide - 1; c >= 0; c--) {
      colX[c] = x - colW[c]
      x = colX[c] - COL_GAP
      if (c > 0) colPaths.push(x + COL_GAP / 2)
    }
  }

  const rowTop: number[] = []
  const rowPaths: number[] = []
  let plazaY = 0
  let y = 0
  for (let r = 0; r < rows; r++) {
    if (r > 0) {
      if (r === plazaAfter) {
        plazaY = y + plazaBand / 2
        y += plazaBand
      } else {
        rowPaths.push(y + ROW_GAP / 2)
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

  const sections: SectionGeom[] = []
  const placed: PlacedPlot[] = []
  drafts.forEach((d, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    // Beds hug the avenue and the plaza so mixed sizes still line up.
    const bx =
      cols === 1
        ? -d.w / 2
        : col < perSide
          ? colX[col] + colW[col] - d.w
          : colX[col]
    const by = row < plazaAfter ? rowTop[row] + rowH[row] - d.h : rowTop[row]
    const ox = bx + BED_PAD
    const oy = by + BED_PAD
    const lawns: Rect[] = []
    for (const cb of d.colAxis.blocks) {
      for (const rb of d.rowAxis.blocks) {
        lawns.push({
          x: ox + cb.start - 2,
          y: oy + rb.start - 2,
          w: cb.len + 4,
          h: rb.len + 4,
        })
      }
    }
    for (const { plot, r, c } of d.plots) {
      placed.push({
        ...plot,
        x: ox + d.colAxis.pos[c - 1],
        y: oy + d.rowAxis.pos[r - 1],
      })
    }
    sections.push({
      name: d.name,
      bed: { x: bx, y: by, w: d.w, h: d.h },
      lawns,
      labelX: bx + d.w / 2,
      labelY: by - 17,
      count: d.plots.length,
    })
  })

  const xs = sections.flatMap((s) => [s.bed.x, s.bed.x + s.bed.w])
  const minX = Math.min(-plazaOuter - 24, ...xs)
  const maxX = Math.max(plazaOuter + 24, ...xs)
  const core: Rect = { x: minX, y: 0, w: maxX - minX, h: y }
  const loop = roundedRect(core, 58, 120)
  const walk = roundedRect(core, 30, Math.max(8, loop.r - 28))
  // Car parks sit between the loop road and the boundary wall; the gate is
  // in the wall on the avenue.
  const gate = { x: 0, y: loop.y + loop.h + 78 }
  const bounds: Rect = {
    x: loop.x - 40,
    y: loop.y - 40,
    w: loop.w + 80,
    h: gate.y + 40 - (loop.y - 40),
  }

  return {
    key: sections
      .map((s) => `${s.name}:${s.bed.x},${s.bed.y},${s.bed.w},${s.bed.h}`)
      .join("|"),
    plots: placed,
    byId: new Map(placed.map((p) => [p.id, p])),
    sections,
    loop,
    walk,
    plaza: { x: 0, y: plazaY, r: plazaR },
    avenueAbove: cols > 1,
    rowPaths,
    colPaths,
    core,
    gate,
    bounds,
  }
}

/** Deterministic 32-bit hash, used to seed scenery and per-plot details. */
export function hashString(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Park–Miller generator: the same seed always draws the same park. */
export function seededRandom(seed: number): () => number {
  let s = seed % 2147483647 || 7
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
