import {
  clamp,
  ellipsePts,
  expandRect,
  LABEL_SPACE,
  rectsOverlap,
  roundedRectPts,
  unionRects,
} from "./site-sections"
import {
  avgWidth,
  circlePts,
  gridSizes,
  pickColumns,
  type Arrangement,
  type StyleInput,
} from "./site-styles"
import type { Feature, Line, MapStyle, Pt, Rect } from "./site-types"

/**
 * Garden lake: an organic lake with a gazebo island at the centre, a lakeside
 * walk and a ring road, and sections set around the ring like petals. The
 * bottom of the ring is kept clear for the entrance road.
 */
function lake({ drafts, rnd }: StyleInput): Arrangement {
  const L = clamp(avgWidth(drafts) * 0.55, 56, 120)
  const rx = L * 1.35
  const ry = L
  const p1 = rnd() * 6
  const p2 = rnd() * 6
  const shore = ellipsePts(
    0,
    0,
    rx,
    ry,
    64,
    (a) => 1 + 0.08 * Math.sin(3 * a + p1) + 0.05 * Math.sin(5 * a + p2)
  )
  const ringX = rx * 1.14 + 40
  const ringY = ry * 1.14 + 40

  // Petals: sections around the ring; grow the ring until none overlap.
  const n = drafts.length
  const angles = drafts.map(
    (_, i) => Math.PI / 2 + ((i + 1) * Math.PI * 2) / (n + 1)
  )
  let grow = 1
  let blocks: Rect[] = []
  for (let iter = 0; iter < 60; iter++) {
    blocks = drafts.map((d, i) => {
      const ux = Math.cos(angles[i])
      const uy = Math.sin(angles[i])
      const support =
        Math.abs(ux) * (d.w / 2) + Math.abs(uy) * ((d.h + LABEL_SPACE) / 2)
      const cx = (ringX + 30) * grow * ux + ux * support
      const cy = (ringY + 30) * grow * uy + uy * support
      return {
        x: cx - d.w / 2,
        y: cy - (d.h + LABEL_SPACE) / 2,
        w: d.w,
        h: d.h + LABEL_SPACE,
      }
    })
    const clash = blocks.some((a, i) =>
      blocks.some((b, j) => j > i && rectsOverlap(a, b, 24))
    )
    if (!clash) break
    grow *= 1.06
  }
  const beds = drafts.map((draft, i) => ({
    draft,
    x: blocks[i].x,
    y: blocks[i].y + LABEL_SPACE,
  }))

  const walks: Line[] = [
    {
      pts: ellipsePts(0, 0, rx * 1.14 + 12, ry * 1.14 + 12, 64),
      closed: true,
      width: 6,
    },
  ]
  // Spokes from the ring road to each section.
  beds.forEach((b, i) => {
    const ux = Math.cos(angles[i])
    const uy = Math.sin(angles[i])
    walks.push({
      pts: [
        { x: ringX * ux, y: ringY * uy },
        { x: b.x + b.draft.w / 2, y: b.y + b.draft.h / 2 },
      ],
      width: 7,
    })
  })
  // Gazebo island with a footbridge to the lakeside walk.
  const ir = L * 0.3
  const island = ellipsePts(
    rx * 0.12,
    -ry * 0.05,
    ir * 1.2,
    ir,
    32,
    (a) => 1 + 0.07 * Math.sin(4 * a + p2)
  )
  walks.push({
    pts: [
      { x: rx * 0.12, y: -ry * 0.05 + ir },
      { x: rx * 0.12, y: ry * 1.14 + 12 },
    ],
    width: 5,
  })

  const all = unionRects([
    ...blocks,
    { x: -ringX, y: -ringY, w: ringX * 2, h: ringY * 2 },
  ])
  const gate = { x: 0, y: all.y + all.h + 92 }
  const roads: Line[] = [
    {
      pts: ellipsePts(0, 0, ringX, ringY, 72),
      closed: true,
      width: 12,
      dashed: true,
    },
    {
      pts: [
        { x: 0, y: ringY },
        { x: 0, y: gate.y + 60 },
      ],
      width: 12,
      dashed: true,
    },
  ]
  const wall = {
    x: all.x - 50,
    y: all.y - 50,
    w: all.w + 100,
    h: gate.y - (all.y - 50),
  }
  const features: Feature[] = [
    { kind: "gazebo", x: rx * 0.12, y: -ry * 0.05, r: ir * 0.62 },
  ]
  return {
    beds,
    roads,
    walks,
    water: [shore],
    islands: [island],
    plazas: [],
    features,
    carParks: [{ x: -132, y: gate.y - 70, w: 100, h: 46 }],
    boundary: roundedRectPts(wall, Math.min(wall.w, wall.h) * 0.3),
    gate,
    avenues: [ellipsePts(0, 0, rx * 1.14 + 30, ry * 1.14 + 30, 40)],
    treeDensity: { inside: 0.8, outside: 1 },
    labels: [
      {
        x: rx * 0.12,
        y: -ry * 0.05 - ir - 16,
        text: "Gazebo",
        tone: "#3f5f2a",
        at: { x: rx * 0.12, y: -ry * 0.05, h: 16 + ir * 0.6 },
      },
    ],
  }
}

/**
 * Floral terraces: staggered rows of sections strung along one winding road,
 * flowerbeds lining the road and a fountain roundabout by the entrance.
 */
function terraces({ drafts, targetAspect, rnd }: StyleInput): Arrangement {
  const GAP_X = 36
  const BAND = 58
  const n = Math.max(1, drafts.length)
  const aspectFor = (cols: number) => {
    const g = gridSizes(drafts, cols)
    const w = g.colW.reduce((s, v) => s + v, 0) + (cols - 1) * GAP_X + 160
    const h =
      g.rowH.reduce((s, v) => s + v + LABEL_SPACE, 0) +
      (g.rows + 1) * BAND +
      120
    return w / h
  }
  const cols = pickColumns(
    n,
    Array.from({ length: n }, (_, i) => i + 1),
    aspectFor,
    targetAspect
  )
  const { rows, rowH } = gridSizes(drafts, cols)

  const roadY: number[] = []
  const beds: Arrangement["beds"] = []
  let y = 0
  for (let r = 0; r < rows; r++) {
    roadY.push(y + BAND / 2)
    y += BAND
    const row = drafts.slice(r * cols, r * cols + cols)
    const width = row.reduce((s, d) => s + d.w, 0) + (row.length - 1) * GAP_X
    let x = -width / 2 + (r % 2 ? 28 : -28)
    for (const draft of row) {
      beds.push({ draft, x, y: y + LABEL_SPACE + rowH[r] - draft.h })
      x += draft.w + GAP_X
    }
    y += LABEL_SPACE + rowH[r]
  }
  // The last band holds the fountain roundabout (ring radius fountainR + 8,
  // road 12 wide) and its label, so it sits low enough to clear the beds.
  const fountainR = 30
  roadY.push(y + Math.max(BAND / 2, fountainR + 8 + 6 + 20))

  const xs = beds.flatMap((b) => [b.x, b.x + b.draft.w])
  const left = Math.min(-80, ...xs) - 34
  const right = Math.max(80, ...xs) + 34

  // One serpentine road: along each band, U-turning at alternate ends.
  // The last band is split around the fountain roundabout.
  const pts: Pt[] = []
  const tail: Pt[] = []
  roadY.forEach((ry, k) => {
    const [a, b] = k % 2 ? [right, left] : [left, right]
    const next = roadY[k + 1]
    if (next === undefined) {
      const edge = fountainR + 8
      pts.push({ x: a, y: ry }, { x: Math.sign(a) * edge, y: ry })
      tail.push({ x: Math.sign(b) * edge, y: ry }, { x: b, y: ry })
      return
    }
    pts.push({ x: a, y: ry }, { x: b, y: ry })
    const r = (next - ry) / 2
    const side = k % 2 ? -1 : 1
    for (let i = 1; i < 12; i++) {
      const t = -Math.PI / 2 + (i / 12) * Math.PI
      pts.push({ x: b + side * Math.cos(t) * r, y: ry + r + Math.sin(t) * r })
    }
  })
  const fy = roadY[roadY.length - 1]
  const gate = { x: 0, y: fy + 120 }
  const roads: Line[] = [
    { pts, width: 12, dashed: true },
    { pts: tail, width: 12, dashed: true },
    { pts: circlePts(0, fy, fountainR + 8, 36), closed: true, width: 12 },
    {
      pts: [
        { x: 0, y: fy + fountainR + 8 },
        { x: 0, y: gate.y + 60 },
      ],
      width: 12,
      dashed: true,
    },
  ]

  // Flowerbeds along the road bands, kept clear of beds and the fountain.
  const features: Feature[] = [
    { kind: "fountain", x: 0, y: fy, r: fountainR - 6 },
  ]
  const bedRects = beds.map((b) =>
    expandRect(
      {
        x: b.x,
        y: b.y - LABEL_SPACE,
        w: b.draft.w,
        h: b.draft.h + LABEL_SPACE,
      },
      6
    )
  )
  for (const ry of roadY) {
    for (let x = left + 26; x < right - 26; x += 34) {
      for (const side of [-1, 1]) {
        const fx = x + (side > 0 ? 17 : 0)
        const f = { x: fx, y: ry + side * 18 }
        const r = 5 + rnd() * 2.5
        const box = { x: f.x - r, y: f.y - r, w: r * 2, h: r * 2 }
        if (
          bedRects.some((b) => rectsOverlap(b, box)) ||
          Math.hypot(f.x, f.y - fy) < fountainR + 30
        )
          continue
        features.push({ kind: "flowerbed", x: f.x, y: f.y, r })
      }
    }
  }
  const wall = { x: left - 60, y: -40, w: right - left + 120, h: gate.y + 40 }
  return {
    beds,
    roads,
    walks: [],
    water: [],
    islands: [],
    plazas: [{ x: 0, y: fy, r: fountainR, surface: "paving" }],
    features,
    carParks: [{ x: 40, y: gate.y - 64, w: 100, h: 46 }],
    boundary: roundedRectPts(wall, 70),
    gate,
    avenues: [],
    treeDensity: { inside: 0.45, outside: 0.95 },
    labels: [
      {
        x: 0,
        y: fy - fountainR - 18,
        text: "Fountain",
        tone: "#2f5d7c",
        at: { x: 0, y: fy, h: 16 },
      },
    ],
  }
}

export const organicStyles: Partial<
  Record<MapStyle, (input: StyleInput) => Arrangement>
> = {
  lake,
  terraces,
}
