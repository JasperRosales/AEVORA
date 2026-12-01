import type { Pt, Rect, SectionGeom, SitePlot, PlacedPlot } from "./site-types"

/**
 * Section drafting shared by every layout style, plus small geometry helpers.
 * A section becomes a gravel bed holding lawn blocks of about five plots a
 * side, like a surveyed plan; each plot sits at its database row/column.
 */

export const PW = 12
export const PH = 14
const GAP = 2
const BLOCK_GAP = 14
const BED_PAD = 9
/** Room above a bed for its label. */
export const LABEL_SPACE = 34

export const collator = new Intl.Collator(undefined, { numeric: true })

export const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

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

export interface SectionDraft {
  name: string
  plots: { plot: SitePlot; r: number; c: number }[]
  colAxis: ReturnType<typeof axis>
  rowAxis: ReturnType<typeof axis>
  /** Bed size (gravel border included). */
  w: number
  h: number
}

/**
 * Places a section's plots on its own grid. Plots with an invalid or
 * duplicate row/column go in extra rows below, so every row stays visible.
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
  const colAxis = axis(Math.max(1, cols), PW)
  const rowAxis = axis(Math.max(1, rows), PH)
  return {
    name,
    plots: placed,
    colAxis,
    rowAxis,
    w: colAxis.size + BED_PAD * 2,
    h: rowAxis.size + BED_PAD * 2,
  }
}

/** One draft per section, in natural order (A, B, … A2, A10). */
export function draftSections(plots: SitePlot[]): SectionDraft[] {
  const bySection = new Map<string, SitePlot[]>()
  for (const plot of plots) {
    const list = bySection.get(plot.section)
    if (list) list.push(plot)
    else bySection.set(plot.section, [plot])
  }
  return [...bySection.keys()]
    .sort(collator.compare)
    .map((name) => draftSection(name, bySection.get(name) ?? []))
}

/** Puts a drafted section's bed at (bx, by) and returns its plots + geometry. */
export function placeSection(
  d: SectionDraft,
  bx: number,
  by: number
): { geom: SectionGeom; plots: PlacedPlot[] } {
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
  return {
    geom: {
      name: d.name,
      bed: { x: bx, y: by, w: d.w, h: d.h },
      lawns,
      labelX: bx + d.w / 2,
      labelY: by - 17,
      count: d.plots.length,
    },
    plots: d.plots.map(({ plot, r, c }) => ({
      ...plot,
      x: ox + d.colAxis.pos[c - 1],
      y: oy + d.rowAxis.pos[r - 1],
    })),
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

/* ---------- geometry ---------- */

/** Rounded rectangle outline, corners sampled as arcs. */
export function roundedRectPts(r: Rect, radius: number, steps = 8): Pt[] {
  const rad = Math.min(radius, r.w / 2, r.h / 2)
  const corners: [number, number, number][] = [
    [r.x + r.w - rad, r.y + rad, -Math.PI / 2],
    [r.x + r.w - rad, r.y + r.h - rad, 0],
    [r.x + rad, r.y + r.h - rad, Math.PI / 2],
    [r.x + rad, r.y + rad, Math.PI],
  ]
  const pts: Pt[] = []
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (i / steps) * (Math.PI / 2)
      pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad })
    }
  }
  return pts
}

export function ellipsePts(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  steps = 48,
  wobble?: (a: number) => number
): Pt[] {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2
    const k = wobble ? wobble(a) : 1
    return { x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k }
  })
}

export function expandRect(r: Rect, pad: number): Rect {
  return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 }
}

export function unionRects(rects: Rect[]): Rect {
  const x0 = Math.min(...rects.map((r) => r.x))
  const y0 = Math.min(...rects.map((r) => r.y))
  const x1 = Math.max(...rects.map((r) => r.x + r.w))
  const y1 = Math.max(...rects.map((r) => r.y + r.h))
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

export function rectsOverlap(a: Rect, b: Rect, margin = 0): boolean {
  return (
    a.x < b.x + b.w + margin &&
    b.x < a.x + a.w + margin &&
    a.y < b.y + b.h + margin &&
    b.y < a.y + a.h + margin
  )
}

export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = dx * dx + dy * dy
  const t = len ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len, 0, 1) : 0
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}

export function distToPolyline(p: Pt, pts: Pt[], closed = false): number {
  let d = Infinity
  const n = closed ? pts.length : pts.length - 1
  for (let i = 0; i < n; i++)
    d = Math.min(d, distToSegment(p, pts[i], pts[(i + 1) % pts.length]))
  return d
}

export function pointInPolygon(p: Pt, poly: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside
    }
  }
  return inside
}
