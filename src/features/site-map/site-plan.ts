import {
  distToPolyline,
  draftSections,
  expandRect,
  hashString,
  placeSection,
  pointInPolygon,
  seededRandom,
  unionRects,
} from "./site-sections"
import { formalStyles, type Arrangement } from "./site-styles"
import { gridStyles } from "./site-styles-grid"
import { organicStyles } from "./site-styles-organic"
import { GATE_SIGN_W, GATE_TOP, wallPiers, wallRuns } from "./site-wall"
import type {
  CarPark,
  Feature,
  Line,
  MapStyle,
  PlacedPlot,
  Pt,
  Rect,
  SectionGeom,
  SitePlan,
  SitePlot,
  Tree,
} from "./site-types"

export const MAP_STYLES: { id: MapStyle; name: string }[] = [
  { id: "chapel", name: "Chapel cross" },
  { id: "lake", name: "Garden lake" },
  { id: "terraces", name: "Floral terraces" },
  { id: "grid", name: "Municipal grid" },
]

const STYLE_BY_ID: Record<string, MapStyle> = {
  "mt-zion": "chapel",
  "eternal-garden": "lake",
  "floral-garden": "terraces",
  "public-cemetery": "grid",
}

/**
 * Each cemetery gets its own kind of park: the known ones are fixed, others
 * are guessed from the name, then from a hash of the id.
 */
export function styleFor(seedKey: string, name = ""): MapStyle {
  if (STYLE_BY_ID[seedKey]) return STYLE_BY_ID[seedKey]
  const n = name.toLowerCase()
  if (/public|municipal|town|city/.test(n)) return "grid"
  if (/lake|eternal|haven|rest/.test(n)) return "lake"
  if (/floral|flower|garden/.test(n)) return "terraces"
  if (/memorial|chapel|park/.test(n)) return "chapel"
  return MAP_STYLES[hashString(seedKey) % MAP_STYLES.length].id
}

const CAR_COLORS = [
  "#f2f2f0",
  "#1d1f22",
  "#9aa3ad",
  "#b22b2b",
  "#2a4f8f",
  "#c8c9c4",
]

function fillCarPark(r: Rect, rnd: () => number): CarPark {
  const cars: CarPark["cars"] = []
  const stalls = Math.floor((r.w - 8) / 9)
  for (let i = 0; i < stalls; i++) {
    if (rnd() < 0.6) {
      cars.push({
        x: r.x + 5.6 + i * 9,
        y: rnd() < 0.5 ? r.y + 5 : r.y + r.h - 16,
        color: CAR_COLORS[(rnd() * CAR_COLORS.length) | 0],
      })
    }
  }
  return { ...r, cars }
}

function bbox(pts: Pt[], pad: number): Rect {
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const x = Math.min(...xs) - pad
  const y = Math.min(...ys) - pad
  return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y }
}

const inRect = (p: Pt, r: Rect) =>
  p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h

function featureClear(p: Pt, f: Feature): boolean {
  switch (f.kind) {
    case "chapel":
      return Math.hypot(p.x - f.x, p.y - f.y) > 70 * f.scale + 8
    case "niches":
      return !inRect(p, expandRect(f, 7))
    case "flowerbed":
      return Math.hypot(p.x - f.x, p.y - f.y) > f.r + 3
    default:
      return Math.hypot(p.x - f.x, p.y - f.y) > f.r + 10
  }
}

/** Random woodland plus formal rows along avenues, kept off everything built. */
function plantTrees(
  a: Arrangement,
  sections: SectionGeom[],
  parks: Rect[],
  area: Rect,
  rnd: () => number
): Tree[] {
  const lines = (list: Line[], margin: number) =>
    list.map((l) => ({
      l,
      box: bbox(l.pts, l.width / 2 + margin),
      m: l.width / 2 + margin,
    }))
  const roads = lines(a.roads, 6)
  const walks = lines(a.walks, 3)
  const waters = a.water.map((poly) => ({ poly, box: bbox(poly, 6) }))
  const blocked = (p: Pt) =>
    sections.some(
      ({ bed }) =>
        p.x > bed.x - 14 &&
        p.x < bed.x + bed.w + 14 &&
        p.y > bed.y - 32 &&
        p.y < bed.y + bed.h + 14
    ) ||
    [...roads, ...walks].some(
      ({ l, box, m }) =>
        inRect(p, box) && distToPolyline(p, l.pts, l.closed) < m
    ) ||
    waters.some(
      ({ poly, box }) =>
        inRect(p, box) &&
        (pointInPolygon(p, poly) || distToPolyline(p, poly, true) < 5)
    ) ||
    a.plazas.some((z) => Math.hypot(p.x - z.x, p.y - z.y) < z.r + 10) ||
    !a.features.every((f) => featureClear(p, f)) ||
    parks.some((r) => inRect(p, expandRect(r, 8))) ||
    distToPolyline(p, a.boundary, true) < 7 ||
    Math.hypot(p.x - a.gate.x, p.y - a.gate.y) < 48

  const trees: Tree[] = []
  const attempts = Math.min(3000, Math.round((area.w * area.h) / 1000))
  for (let i = 0; i < attempts; i++) {
    const p = { x: area.x + rnd() * area.w, y: area.y + rnd() * area.h }
    const inside = pointInPolygon(p, a.boundary)
    const keep = rnd() < (inside ? a.treeDensity.inside : a.treeDensity.outside)
    if (!keep || blocked(p)) continue
    trees.push({
      ...p,
      r: inside ? 5 + rnd() * 6 : 7 + rnd() * 9,
      k: (rnd() * 4) | 0,
      inside,
    })
  }
  for (const avenue of a.avenues) {
    for (let s = 0; s < avenue.length - 1; s++) {
      const p0 = avenue[s]
      const p1 = avenue[s + 1]
      const len = Math.hypot(p1.x - p0.x, p1.y - p0.y)
      const nx = -(p1.y - p0.y) / (len || 1)
      const ny = (p1.x - p0.x) / (len || 1)
      for (let d = 18, i = 0; d < len - 9; d += 18, i++) {
        for (const side of [-1, 1]) {
          const p = {
            x: p0.x + ((p1.x - p0.x) * d) / len + nx * 24 * side,
            y: p0.y + ((p1.y - p0.y) * d) / len + ny * 24 * side,
          }
          if (!blocked(p))
            trees.push({
              ...p,
              r: 4.6 + rnd() * 1.2,
              k: (i + (side > 0 ? 1 : 0)) % 2,
              inside: true,
            })
        }
      }
    }
  }
  return trees
}

/**
 * Builds a cemetery's whole park from its plots. `seedKey` (the cemetery id)
 * picks the style and keeps trees and cars in place between visits.
 */
export function buildSitePlan(
  plots: SitePlot[],
  opts: {
    seedKey: string
    name?: string
    style?: MapStyle
    targetAspect?: number
  }
): SitePlan {
  const style = opts.style ?? styleFor(opts.seedKey, opts.name)
  const rnd = seededRandom(hashString(`${opts.seedKey}:${style}`))
  const arrange = { ...formalStyles, ...gridStyles, ...organicStyles }[style]!
  const a = arrange({
    drafts: draftSections(plots),
    targetAspect: opts.targetAspect ?? 1.5,
    rnd,
  })

  const sections: SectionGeom[] = []
  const placed: PlacedPlot[] = []
  for (const b of a.beds) {
    const { geom, plots: list } = placeSection(b.draft, b.x, b.y)
    sections.push(geom)
    placed.push(...list)
  }
  const carParks = a.carParks.map((r) => fillCarPark(r, rnd))
  const bounds = expandRect(
    unionRects([
      bbox(a.boundary, 0),
      ...carParks,
      { x: a.gate.x - 60, y: a.gate.y, w: 120, h: 30 },
    ]),
    40
  )
  const trees = plantTrees(a, sections, carParks, expandRect(bounds, 160), rnd)
  const name = opts.name?.trim() ?? ""
  const walls = wallRuns(a.boundary, a.gate)

  return {
    key: `${style}|${name}|${sections.map((s) => `${s.name}:${s.bed.x | 0},${s.bed.y | 0},${s.bed.w},${s.bed.h}`).join("|")}`,
    style,
    seedKey: opts.seedKey,
    name,
    plots: placed,
    byId: new Map(placed.map((p) => [p.id, p])),
    sections,
    boundary: a.boundary,
    walls,
    piers: wallPiers(walls, a.gate),
    roads: a.roads,
    walks: a.walks,
    water: a.water,
    islands: a.islands,
    plazas: a.plazas,
    features: a.features,
    carParks,
    gate: a.gate,
    trees,
    labels: [
      ...sections.map((s) => ({
        x: s.labelX,
        y: s.labelY,
        text: `Section ${s.name}`,
        tone: "#102b52",
        fitWidth: s.bed.w + 14,
        at: { x: s.labelX, y: s.bed.y + 3, h: 5 },
      })),
      ...a.labels,
      // Above the entrance arch in 3D, where the board carries the name too.
      {
        x: a.gate.x,
        y: a.gate.y + 22,
        text: name || "Main Entrance",
        tone: "#061633",
        at: { x: a.gate.x, y: a.gate.y, h: GATE_TOP + 4 },
        sign: GATE_SIGN_W,
      },
    ],
    bounds,
  }
}
