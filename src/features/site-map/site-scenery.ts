import {
  hashString,
  ROAD_W,
  seededRandom,
  type Rect,
  type SiteLayout,
} from "./site-geometry"

/**
 * Draws the static aerial scenery (ground, roads, beds, trees, chapel, car
 * parks) as one SVG string. It holds only numbers and fixed colours — never
 * user text — so it is safe to inject, and it is far cheaper than thousands
 * of React nodes for decoration that never changes after load.
 */

type RoundRect = Rect & { r: number }

let textures: { grass: string; asphalt: string; gravel: string } | null = null

function tile(
  n: number,
  fn: (x: number, y: number) => [number, number, number, number]
): string {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = n
  const ctx = canvas.getContext("2d")
  if (!ctx) return ""
  const img = ctx.createImageData(n, n)
  for (let i = 0; i < n * n; i++) img.data.set(fn(i % n, (i / n) | 0), i * 4)
  ctx.putImageData(img, 0, 0)
  return canvas.toDataURL()
}

/** Noise tiles for grass, asphalt and gravel; generated once per session. */
function getTextures() {
  if (textures) return textures
  const rnd = seededRandom(7)
  textures = {
    grass: tile(128, (x, y) => {
      const s = Math.sin(x * 0.21 + y * 0.05) * Math.cos(y * 0.17 - x * 0.04)
      return rnd() < 0.55
        ? [18, 40, 8, (rnd() * 90 + (s > 0.3 ? 40 : 0)) | 0]
        : [225, 240, 170, (rnd() * 60) | 0]
    }),
    asphalt: tile(64, () =>
      rnd() < 0.5
        ? [0, 0, 0, (rnd() * 45) | 0]
        : [255, 255, 255, (rnd() * 30) | 0]
    ),
    gravel: tile(64, () =>
      rnd() < 0.5
        ? [90, 80, 60, (rnd() * 70) | 0]
        : [255, 252, 240, (rnd() * 60) | 0]
    ),
  }
  return textures
}

const f = (n: number) => n.toFixed(1)

function rrPath({ x, y, w, h, r }: RoundRect): string {
  return `M${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z`
}

/** Distance from a point to the outline of a rounded rectangle. */
function ringDistance(rr: RoundRect, x: number, y: number): number {
  const cx = rr.x + rr.w / 2
  const cy = rr.y + rr.h / 2
  const dx = Math.max(0, Math.abs(x - cx) - (rr.w / 2 - rr.r))
  const dy = Math.max(0, Math.abs(y - cy) - (rr.h / 2 - rr.r))
  if (dx === 0 && dy === 0) {
    return Math.min(rr.w / 2 - Math.abs(x - cx), rr.h / 2 - Math.abs(y - cy))
  }
  return Math.abs(Math.hypot(dx, dy) - rr.r)
}

function defs(p: string): string {
  const t = getTextures()
  const canopy = ["#3f7a2e", "#2f6526", "#4d8a35", "#5a7f2c"]
  const light = ["#7fb85a", "#5e9a44", "#8cc063", "#93a957"]
  return `<defs>
<pattern id="${p}grass" width="48" height="48" patternUnits="userSpaceOnUse"><image href="${t.grass}" width="48" height="48"/></pattern>
<pattern id="${p}asph" width="16" height="16" patternUnits="userSpaceOnUse"><image href="${t.asphalt}" width="16" height="16"/></pattern>
<pattern id="${p}grav" width="14" height="14" patternUnits="userSpaceOnUse"><image href="${t.gravel}" width="14" height="14"/></pattern>
${canopy.map((c, i) => `<radialGradient id="${p}tg${i}" cx=".38" cy=".34" r=".7"><stop offset="0" stop-color="${light[i]}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="#1d3f17"/></radialGradient>`).join("")}
<radialGradient id="${p}blobL"><stop offset="0" stop-color="#b8d67e" stop-opacity=".45"/><stop offset="1" stop-color="#b8d67e" stop-opacity="0"/></radialGradient>
<radialGradient id="${p}blobD"><stop offset="0" stop-color="#2f5a20" stop-opacity=".4"/><stop offset="1" stop-color="#2f5a20" stop-opacity="0"/></radialGradient>
</defs>`
}

function road(p: string, d: string, w: number): string {
  return `<path d="${d}" fill="none" stroke="#c9c4b3" stroke-width="${w + 4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#7d807c" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="url(#${p}asph)" stroke-width="${w}" stroke-linecap="round"/>`
}

function chapel(p: string, rnd: () => number): string {
  let g = `<circle r="64" fill="#86b45a"/><circle r="64" fill="url(#${p}grass)"/><circle r="50" fill="#ddd4be"/><circle r="50" fill="url(#${p}grav)"/>`
  const flowers = ["#e86a8a", "#f2c14e", "#f4f0e6", "#c45ad6"]
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    g += `<circle cx="${f(Math.cos(a) * 57)}" cy="${f(Math.sin(a) * 57)}" r="${f(2 + rnd() * 0.5)}" fill="${flowers[i % 4]}"/>`
  }
  return `${g}<g transform="translate(0 -4)">
<path d="M-17-46H17V-14H40V8H17V38H-17V8H-40V-14H-17Z" fill="rgba(0,0,0,.35)" transform="translate(5 6)"/>
<rect x="-17" y="-46" width="17" height="84" fill="#b5523a"/><rect x="0" y="-46" width="17" height="84" fill="#7c2e1f"/>
<rect x="-40" y="-14" width="80" height="11" fill="#bf5a40"/><rect x="-40" y="-3" width="80" height="11" fill="#84321f"/>
<path d="M0-46V38M-40-3H40" stroke="#d9a18c" stroke-width="1.2"/>
<g transform="translate(0 46)"><rect x="-8" y="-8" width="16" height="16" fill="rgba(0,0,0,.35)" transform="translate(4 5)"/><path d="M-8-8H8L0 0Z" fill="#c25d42"/><path d="M8-8V8L0 0Z" fill="#7a2c1d"/><path d="M8 8H-8L0 0Z" fill="#8f3624"/><path d="M-8 8V-8L0 0Z" fill="#ad4b33"/><circle r="1.4" fill="#e8d9b0"/></g></g>`
}

function carPark(p: string, x0: number, y0: number, rnd: () => number): string {
  const colours = [
    "#f2f2f0",
    "#1d1f22",
    "#9aa3ad",
    "#b22b2b",
    "#2a4f8f",
    "#c8c9c4",
  ]
  let g = `<rect x="${x0}" y="${y0}" width="100" height="46" rx="4" fill="#c9c4b3"/><rect x="${x0 + 2}" y="${y0 + 2}" width="96" height="42" rx="3" fill="#7d807c"/><rect x="${x0 + 2}" y="${y0 + 2}" width="96" height="42" fill="url(#${p}asph)"/>`
  for (let i = 0; i < 11; i++) {
    const x = x0 + 4 + i * 9
    g += `<path d="M${x} ${y0 + 4}v14M${x} ${y0 + 28}v14" stroke="#e8e6dc" stroke-width=".7"/>`
    if (rnd() < 0.6) {
      const y = rnd() < 0.5 ? y0 + 5 : y0 + 29
      const c = colours[(rnd() * colours.length) | 0]
      g += `<rect x="${x + 2.6}" y="${y + 1.5}" width="5.8" height="11" rx="1.6" fill="rgba(0,0,0,.35)"/><rect x="${x + 1.6}" y="${y}" width="5.8" height="11" rx="1.6" fill="${c}"/><rect x="${x + 2.3}" y="${y + 2.4}" width="4.4" height="2.4" rx=".6" fill="#2b3440" opacity=".85"/><rect x="${x + 2.3}" y="${y + 7.4}" width="4.4" height="1.8" rx=".6" fill="#2b3440" opacity=".7"/>`
    }
  }
  return g
}

const cache = new Map<string, string>()

/** Memoised `buildScenery`: status edits reuse the same string (and DOM). */
export function getScenery(L: SiteLayout, seedKey: string, p: string): string {
  const key = `${p}|${seedKey}|${L.key}`
  let svg = cache.get(key)
  if (svg === undefined) {
    svg = buildScenery(L, seedKey, p)
    if (cache.size > 8) cache.delete(cache.keys().next().value!)
    cache.set(key, svg)
  }
  return svg
}

/**
 * Builds the scenery for a layout. `seedKey` (the cemetery id) keeps trees
 * and parked cars in the same place on every visit; `p` prefixes every id so
 * two maps can share a page.
 */
export function buildScenery(
  L: SiteLayout,
  seedKey: string,
  p: string
): string {
  const rnd = seededRandom(hashString(seedKey))
  const P = L.plaza
  const loop = L.loop
  const loopBottom = loop.y + loop.h
  const wall: RoundRect = {
    x: loop.x - 30,
    y: loop.y - 30,
    w: loop.w + 60,
    h: L.gate.y - (loop.y - 30),
    r: loop.r + 30,
  }
  const B = L.bounds
  let g = defs(p)

  // Ground, the park lawn inside the wall, soft light/dark patches, texture.
  g += `<rect x="${B.x - 2000}" y="${B.y - 2000}" width="${B.w + 4000}" height="${B.h + 4000}" fill="#3d6b2b"/>`
  g += `<path d="${rrPath(wall)}" fill="#7fa955"/>`
  const blobs = Math.round((wall.w * wall.h) / 12000)
  for (let i = 0; i < blobs; i++) {
    const r = 40 + rnd() * 110
    g += `<ellipse cx="${f(wall.x + rnd() * wall.w)}" cy="${f(wall.y + rnd() * wall.h)}" rx="${f(r)}" ry="${f(r * (0.5 + rnd() * 0.5))}" fill="url(#${p}${rnd() > 0.5 ? "blobL" : "blobD"})"/>`
  }
  g += `<rect x="${B.x - 2000}" y="${B.y - 2000}" width="${B.w + 4000}" height="${B.h + 4000}" fill="url(#${p}grass)"/>`
  g += `<path d="${rrPath(wall)}" fill="none" stroke="#d9d3c2" stroke-width="2.5"/><path d="${rrPath(wall)}" fill="none" stroke="rgba(0,0,0,.25)" transform="translate(1.5 2)"/>`

  // Gravel walk inside the loop, plus walks between section rows.
  const walk = rrPath(L.walk)
  g += `<path d="${walk}" fill="none" stroke="#d6ccb2" stroke-width="6"/><path d="${walk}" fill="none" stroke="url(#${p}grav)" stroke-width="6"/>`
  const walks = [
    ...L.rowPaths.map(
      (y) => `M${f(L.walk.x)} ${f(y)}H${f(L.walk.x + L.walk.w)}`
    ),
    ...L.colPaths.map(
      (x) => `M${f(x)} ${f(L.walk.y)}V${f(L.walk.y + L.walk.h)}`
    ),
  ]
  for (const d of walks) {
    g += `<path d="${d}" stroke="#d6ccb2" stroke-width="8"/><path d="${d}" stroke="url(#${p}grav)" stroke-width="8"/>`
  }

  // Roads: loop, avenue (through the gate), cross road, roundabout.
  const loopD = rrPath(loop)
  const above = L.avenueAbove ? `M0 ${f(loop.y)}V${f(P.y - P.r)}` : ""
  const below = `M0 ${f(P.y + P.r)}V${f(L.gate.y + 60)}`
  const cross = `M${f(loop.x)} ${f(P.y)}H${f(-P.r)}M${f(P.r)} ${f(P.y)}H${f(loop.x + loop.w)}`
  const ring = `M${f(-P.r)} ${f(P.y)}a${f(P.r)} ${f(P.r)} 0 1 0 ${f(P.r * 2)} 0a${f(P.r)} ${f(P.r)} 0 1 0 ${f(-P.r * 2)} 0`
  g +=
    road(p, loopD, ROAD_W) +
    road(p, above + below + cross, ROAD_W + 1) +
    road(p, ring, ROAD_W + 1)
  g += `<path d="${loopD}${above}${below}${cross}" fill="none" stroke="#efe9d2" stroke-width=".8" stroke-dasharray="7 9" opacity=".7"/>`

  // Section beds: drop shadow, gravel, hedge, then the lawn blocks.
  let lawns = ""
  for (const s of L.sections) {
    const { x, y, w, h } = s.bed
    g += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="10" fill="#2c5a22" transform="translate(2 3)" opacity=".5"/><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="10" fill="#d7ceb4" stroke="#2f6326" stroke-width="5"/><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="10" fill="url(#${p}grav)"/>`
    for (const l of s.lawns) {
      lawns += `<rect x="${f(l.x)}" y="${f(l.y)}" width="${f(l.w)}" height="${f(l.h)}" rx="3" fill="#86b45a"/><rect x="${f(l.x)}" y="${f(l.y)}" width="${f(l.w)}" height="${f(l.h)}" rx="3" fill="url(#${p}grass)"/>`
    }
  }
  g += lawns

  // Trees: random canopies kept off beds, roads, walks, plaza and car parks.
  const blocked = (x: number, y: number) =>
    L.sections.some(
      ({ bed }) =>
        x > bed.x - 14 &&
        x < bed.x + bed.w + 14 &&
        y > bed.y - 32 &&
        y < bed.y + bed.h + 14
    ) ||
    Math.hypot(x - P.x, y - P.y) < P.r + 26 ||
    (Math.abs(x) < 20 && (L.avenueAbove || y > P.y)) ||
    (Math.abs(y - P.y) < 18 && x > loop.x - 12 && x < loop.x + loop.w + 12) ||
    ringDistance(loop, x, y) < 14 ||
    ringDistance(L.walk, x, y) < 7 ||
    L.rowPaths.some(
      (py) => Math.abs(y - py) < 9 && x > L.walk.x && x < L.walk.x + L.walk.w
    ) ||
    L.colPaths.some(
      (px) => Math.abs(x - px) < 9 && y > L.walk.y && y < L.walk.y + L.walk.h
    ) ||
    (y > loopBottom - 4 && y < L.gate.y + 12 && Math.abs(x) < 190)
  const inPark = (x: number, y: number) =>
    x > wall.x && x < wall.x + wall.w && y > wall.y && y < wall.y + wall.h
  let shadows = ""
  let trees = ""
  const tree = (x: number, y: number, r: number, k: number, n: number) => {
    shadows += `<ellipse cx="${f(x + r * 0.55)}" cy="${f(y + r * 0.7)}" rx="${f(r * 1.25)}" ry="${f(r * 1.05)}" fill="rgba(10,25,5,.28)"/>`
    for (let j = 0; j < n; j++) {
      const a = rnd() * Math.PI * 2
      const d = r * 0.45 * rnd()
      trees += `<circle cx="${f(x + Math.cos(a) * d)}" cy="${f(y + Math.sin(a) * d)}" r="${f(r * (0.6 + rnd() * 0.35))}" fill="url(#${p}tg${k})"/>`
    }
  }
  const sx = B.x - 160
  const sy = B.y - 160
  const sw = B.w + 320
  const sh = B.h + 320
  const attempts = Math.min(2600, Math.round((sw * sh) / 1000))
  for (let i = 0; i < attempts; i++) {
    const x = sx + rnd() * sw
    const y = sy + rnd() * sh
    const inside = inPark(x, y)
    if (blocked(x, y) || (inside && rnd() < 0.35)) continue
    tree(
      x,
      y,
      inside ? 5 + rnd() * 6 : 7 + rnd() * 9,
      (rnd() * 4) | 0,
      3 + ((rnd() * 3) | 0)
    )
  }
  // Avenue trees: a formal row either side of the avenue and cross road.
  const avenueTree = (x: number, y: number, i: number) => {
    if (
      L.sections.some(
        ({ bed }) =>
          x > bed.x - 6 &&
          x < bed.x + bed.w + 6 &&
          y > bed.y - 6 &&
          y < bed.y + bed.h + 6
      )
    )
      return
    if (Math.hypot(x - P.x, y - P.y) < P.r + 22) return
    if (
      L.rowPaths.some((py) => Math.abs(y - py) < 9) ||
      L.colPaths.some((px) => Math.abs(x - px) < 9)
    )
      return
    const r = 4.6 + rnd() * 1.2
    shadows += `<ellipse cx="${f(x + r * 0.6)}" cy="${f(y + r * 0.75)}" rx="${f(r * 1.2)}" ry="${f(r)}" fill="rgba(10,25,5,.3)"/>`
    trees += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#${p}tg${i % 2})"/><circle cx="${f(x - 1)}" cy="${f(y - 1)}" r="${f(r * 0.55)}" fill="url(#${p}tg2)" opacity=".8"/>`
  }
  for (
    let y = (L.avenueAbove ? loop.y : P.y) + 20, i = 0;
    y < loopBottom - 14;
    y += 18, i++
  ) {
    avenueTree(-24, y, i)
    avenueTree(24, y, i + 1)
  }
  for (let x = loop.x + 22, i = 0; x < loop.x + loop.w - 14; x += 18, i++) {
    avenueTree(x, P.y - 24, i)
    avenueTree(x, P.y + 24, i + 1)
  }

  // Car parks and gate posts between the loop road and the boundary wall.
  const lotY = loopBottom + 16
  g += carPark(p, -172, lotY, rnd) + carPark(p, 72, lotY, rnd)
  const gy = L.gate.y
  g += `<path d="M-30 ${gy}h-10M30 ${gy}h10" stroke="#ebe6d6" stroke-width="3"/><rect x="-38" y="${gy - 6}" width="9" height="12" fill="#f0ebdc" stroke="#9c937c"/><rect x="29" y="${gy - 6}" width="9" height="12" fill="#f0ebdc" stroke="#9c937c"/>`
  g += shadows + trees

  // Plaza and chapel, scaled to the roundabout.
  g += `<g transform="translate(${f(P.x)} ${f(P.y)}) scale(${(P.r / 72).toFixed(3)})">${chapel(p, rnd)}</g>`
  return g
}
