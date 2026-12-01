import { hashString, seededRandom } from "./site-sections"
import { getNoiseUrls } from "./site-textures"
import { GATE_PILLAR, GATE_PILLAR_W } from "./site-wall"
import type { CarPark, Feature, Line, Pt, SitePlan } from "./site-types"

/**
 * Draws a plan's static scenery as one SVG string (the flat "Plan" view, the
 * overview inset and the details-panel crop). It holds only numbers and fixed
 * colours — never user text — so it is safe to inject, and far cheaper than
 * thousands of React nodes for decoration that never changes.
 */

const f = (n: number) => n.toFixed(1)
const polyD = (pts: Pt[], closed = false) =>
  `M${pts.map((p) => `${f(p.x)} ${f(p.y)}`).join("L")}${closed ? "Z" : ""}`

function defs(p: string): string {
  const t = getNoiseUrls()
  const canopy = ["#3f7a2e", "#2f6526", "#4d8a35", "#5a7f2c"]
  const light = ["#7fb85a", "#5e9a44", "#8cc063", "#93a957"]
  return `<defs>
<pattern id="${p}grass" width="48" height="48" patternUnits="userSpaceOnUse"><image href="${t.grass}" width="48" height="48"/></pattern>
<pattern id="${p}asph" width="16" height="16" patternUnits="userSpaceOnUse"><image href="${t.asphalt}" width="16" height="16"/></pattern>
<pattern id="${p}grav" width="14" height="14" patternUnits="userSpaceOnUse"><image href="${t.gravel}" width="14" height="14"/></pattern>
${canopy.map((c, i) => `<radialGradient id="${p}tg${i}" cx=".38" cy=".34" r=".7"><stop offset="0" stop-color="${light[i]}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="#1d3f17"/></radialGradient>`).join("")}
<radialGradient id="${p}blobL"><stop offset="0" stop-color="#b8d67e" stop-opacity=".45"/><stop offset="1" stop-color="#b8d67e" stop-opacity="0"/></radialGradient>
<radialGradient id="${p}blobD"><stop offset="0" stop-color="#2f5a20" stop-opacity=".4"/><stop offset="1" stop-color="#2f5a20" stop-opacity="0"/></radialGradient>
<radialGradient id="${p}water" cx=".45" cy=".4" r=".75"><stop offset="0" stop-color="#5fa8c8"/><stop offset=".7" stop-color="#3a7fa3"/><stop offset="1" stop-color="#2b6584"/></radialGradient>
</defs>`
}

function road(p: string, l: Line): string {
  const d = polyD(l.pts, l.closed)
  const w = l.width
  return `<path d="${d}" fill="none" stroke="#c9c4b3" stroke-width="${w + 4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#7d807c" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="url(#${p}asph)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
}

function walk(p: string, l: Line): string {
  const d = polyD(l.pts, l.closed)
  return `<path d="${d}" fill="none" stroke="#d6ccb2" stroke-width="${l.width}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="url(#${p}grav)" stroke-width="${l.width}" stroke-linecap="round" stroke-linejoin="round"/>`
}

function chapel(rnd: () => number): string {
  const flowers = ["#e86a8a", "#f2c14e", "#f4f0e6", "#c45ad6"]
  let g = ""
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

function feature(p: string, ft: Feature, rnd: () => number): string {
  switch (ft.kind) {
    case "chapel":
      return `<g transform="translate(${f(ft.x)} ${f(ft.y)}) scale(${ft.scale.toFixed(3)})">${chapel(rnd)}</g>`
    case "fountain": {
      const r = ft.r
      return `<g transform="translate(${f(ft.x)} ${f(ft.y)})"><circle r="${f(r + 2)}" fill="rgba(0,0,0,.25)" transform="translate(2 3)"/><circle r="${f(r)}" fill="#cfc8b8"/><circle r="${f(r * 0.82)}" fill="url(#${p}water)"/><circle r="${f(r * 0.32)}" fill="#d9d2c2"/><circle r="${f(r * 0.18)}" fill="#e9f5fb"/><circle r="${f(r * 0.55)}" fill="none" stroke="#e9f5fb" stroke-width=".8" stroke-dasharray="1.5 2.5" opacity=".8"/></g>`
    }
    case "gazebo": {
      const r = ft.r
      const oct = Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8
        return { x: Math.cos(a) * r, y: Math.sin(a) * r }
      })
      const ridges = oct.map((q) => `M0 0L${f(q.x)} ${f(q.y)}`).join("")
      return `<g transform="translate(${f(ft.x)} ${f(ft.y)})"><path d="${polyD(oct, true)}" fill="rgba(0,0,0,.3)" transform="translate(3 4)"/><path d="${polyD(oct, true)}" fill="#8e4a32"/><path d="${ridges}" stroke="#c98a6a" stroke-width="1"/><circle r="${f(r * 0.14)}" fill="#e2c9a0"/></g>`
    }
    case "flowerbed": {
      const colours = ["#e86a8a", "#f2c14e", "#f4f0e6", "#c45ad6", "#ff8a3d"]
      let g = `<circle cx="${f(ft.x)}" cy="${f(ft.y)}" r="${f(ft.r)}" fill="#6b4a32"/>`
      for (let i = 0; i < 7; i++) {
        const a = rnd() * Math.PI * 2
        const d = rnd() * ft.r * 0.7
        g += `<circle cx="${f(ft.x + Math.cos(a) * d)}" cy="${f(ft.y + Math.sin(a) * d)}" r="1.6" fill="${colours[(rnd() * colours.length) | 0]}"/>`
      }
      return g
    }
    case "niches": {
      const cell = 6
      let lines = ""
      if (ft.vertical) {
        for (let y = ft.y + cell; y < ft.y + ft.h; y += cell)
          lines += `M${f(ft.x)} ${f(y)}h${f(ft.w)}`
        lines += `M${f(ft.x + ft.w / 2)} ${f(ft.y)}v${f(ft.h)}`
      } else {
        for (let x = ft.x + cell; x < ft.x + ft.w; x += cell)
          lines += `M${f(x)} ${f(ft.y)}v${f(ft.h)}`
      }
      return `<rect x="${f(ft.x + 2)}" y="${f(ft.y + 3)}" width="${f(ft.w)}" height="${f(ft.h)}" fill="rgba(0,0,0,.3)"/><rect x="${f(ft.x)}" y="${f(ft.y)}" width="${f(ft.w)}" height="${f(ft.h)}" fill="#dcd5c6" stroke="#9c9381"/><path d="${lines}" stroke="#a89f8d" stroke-width=".6"/>`
    }
  }
}

function carPark(p: string, c: CarPark): string {
  let g = `<rect x="${f(c.x)}" y="${f(c.y)}" width="${f(c.w)}" height="${f(c.h)}" rx="4" fill="#c9c4b3"/><rect x="${f(c.x + 2)}" y="${f(c.y + 2)}" width="${f(c.w - 4)}" height="${f(c.h - 4)}" rx="3" fill="#7d807c"/><rect x="${f(c.x + 2)}" y="${f(c.y + 2)}" width="${f(c.w - 4)}" height="${f(c.h - 4)}" fill="url(#${p}asph)"/>`
  for (let x = c.x + 4; x < c.x + c.w - 4; x += 9) {
    g += `<path d="M${f(x)} ${f(c.y + 4)}v14M${f(x)} ${f(c.y + c.h - 18)}v14" stroke="#e8e6dc" stroke-width=".7"/>`
  }
  for (const car of c.cars) {
    g += `<rect x="${f(car.x + 1)}" y="${f(car.y + 1.5)}" width="5.8" height="11" rx="1.6" fill="rgba(0,0,0,.35)"/><rect x="${f(car.x)}" y="${f(car.y)}" width="5.8" height="11" rx="1.6" fill="${car.color}"/><rect x="${f(car.x + 0.7)}" y="${f(car.y + 2.4)}" width="4.4" height="2.4" rx=".6" fill="#2b3440" opacity=".85"/><rect x="${f(car.x + 0.7)}" y="${f(car.y + 7.4)}" width="4.4" height="1.8" rx=".6" fill="#2b3440" opacity=".7"/>`
  }
  return g
}

/** Perimeter wall with piers, and the entrance: pillars, beam, open gates. */
function perimeter(P: SitePlan): string {
  const runs = P.walls.map((r) => polyD(r)).join("")
  let g = `<path d="${runs}" fill="none" stroke="rgba(20,30,10,.32)" stroke-width="5" stroke-linecap="square" transform="translate(1.8 2.6)"/>`
  g += `<path d="${runs}" fill="none" stroke="#a89e89" stroke-width="5" stroke-linecap="square" stroke-linejoin="round"/>`
  g += `<path d="${runs}" fill="none" stroke="#efe8d8" stroke-width="3" stroke-linecap="square" stroke-linejoin="round"/>`
  for (const p of P.piers)
    g += `<rect x="${f(p.x - 3)}" y="${f(p.y - 3)}" width="6" height="6" fill="#f4eee1" stroke="#a89e89" stroke-width=".8"/>`
  const { x, y } = P.gate
  const half = GATE_PILLAR_W / 2
  // Gate leaves, open into the park.
  for (const side of [-1, 1]) {
    const hx = x + side * (GATE_PILLAR - half)
    const len = GATE_PILLAR - half - 0.5
    g += `<path d="M${f(hx)} ${f(y)}l${f(-side * Math.cos(1.25) * len)} ${f(-Math.sin(1.25) * len)}" stroke="#2c3136" stroke-width="1.4"/>`
  }
  g += `<rect x="${f(x - GATE_PILLAR)}" y="${f(y - 2.2)}" width="${f(GATE_PILLAR * 2)}" height="4.4" fill="#e9e1cf" stroke="#a89e89" stroke-width=".8" opacity=".95"/>`
  for (const side of [-1, 1])
    g += `<rect x="${f(x + side * GATE_PILLAR - half - 1)}" y="${f(y - half - 1)}" width="${f(GATE_PILLAR_W + 2)}" height="${f(GATE_PILLAR_W + 2)}" fill="#f4eee1" stroke="#8f856f" stroke-width="1"/><circle cx="${f(x + side * GATE_PILLAR)}" cy="${f(y)}" r="2.2" fill="#ded5c1" stroke="#a89e89" stroke-width=".6"/>`
  return g
}

/** Builds the scenery for a plan; `p` prefixes ids so two maps can coexist. */
export function buildScenery(P: SitePlan, p: string): string {
  const rnd = seededRandom(hashString(`${P.seedKey}:svg`))
  const B = P.bounds
  const wall = polyD(P.boundary, true)
  let g = defs(p)
  // Ground reaches past the furthest zoom-out (home ÷ 1.6), not further.
  const M = Math.max(B.w, B.h) * 0.6
  g += `<rect x="${f(B.x - M)}" y="${f(B.y - M)}" width="${f(B.w + 2 * M)}" height="${f(B.h + 2 * M)}" fill="#3d6b2b"/>`
  g += `<path d="${wall}" fill="#7fa955"/>`
  for (let i = 0, n = Math.round((B.w * B.h) / 14000); i < n; i++) {
    const r = 40 + rnd() * 110
    g += `<ellipse cx="${f(B.x + rnd() * B.w)}" cy="${f(B.y + rnd() * B.h)}" rx="${f(r)}" ry="${f(r * (0.5 + rnd() * 0.5))}" fill="url(#${p}${rnd() > 0.5 ? "blobL" : "blobD"})"/>`
  }
  g += `<rect x="${f(B.x - M)}" y="${f(B.y - M)}" width="${f(B.w + 2 * M)}" height="${f(B.h + 2 * M)}" fill="url(#${p}grass)"/>`

  for (const w of P.water) {
    const d = polyD(w, true)
    g += `<path d="${d}" fill="#d8c9a0" stroke="#d8c9a0" stroke-width="7" stroke-linejoin="round"/><path d="${d}" fill="url(#${p}water)"/>`
  }
  for (const isl of P.islands)
    g += `<path d="${polyD(isl, true)}" fill="#86b45a" stroke="#d8c9a0" stroke-width="2"/><path d="${polyD(isl, true)}" fill="url(#${p}grass)"/>`
  for (const w of P.walks) g += walk(p, w)
  // Turning circles: kerb under the roads, asphalt over the centre line.
  const turns = P.plazas.filter((z) => z.surface === "asphalt")
  for (const z of turns)
    g += `<circle cx="${f(z.x)}" cy="${f(z.y)}" r="${f(z.r + 2)}" fill="#c9c4b3"/>`
  for (const r of P.roads) g += road(p, r)
  const dashed = P.roads
    .filter((r) => r.dashed)
    .map((r) => polyD(r.pts, r.closed))
    .join("")
  if (dashed)
    g += `<path d="${dashed}" fill="none" stroke="#efe9d2" stroke-width=".8" stroke-dasharray="7 9" opacity=".7"/>`
  for (const z of turns)
    g += `<circle cx="${f(z.x)}" cy="${f(z.y)}" r="${f(z.r)}" fill="#7d807c"/><circle cx="${f(z.x)}" cy="${f(z.y)}" r="${f(z.r)}" fill="url(#${p}asph)"/>`
  for (const z of P.plazas) {
    if (z.surface === "asphalt") continue
    const base =
      z.surface === "lawn"
        ? "#86b45a"
        : z.surface === "gravel"
          ? "#ddd4be"
          : "#d8d2c6"
    const tex = z.surface === "lawn" ? "grass" : "grav"
    g += `<circle cx="${f(z.x)}" cy="${f(z.y)}" r="${f(z.r)}" fill="${base}"/><circle cx="${f(z.x)}" cy="${f(z.y)}" r="${f(z.r)}" fill="url(#${p}${tex})"/>`
  }
  for (const c of P.carParks) g += carPark(p, c)

  let lawns = ""
  for (const s of P.sections) {
    const { x, y, w, h } = s.bed
    g += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="10" fill="#2c5a22" transform="translate(2 3)" opacity=".5"/><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="10" fill="#d7ceb4" stroke="#2f6326" stroke-width="5"/><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="10" fill="url(#${p}grav)"/>`
    for (const l of s.lawns) {
      lawns += `<rect x="${f(l.x)}" y="${f(l.y)}" width="${f(l.w)}" height="${f(l.h)}" rx="3" fill="#86b45a"/><rect x="${f(l.x)}" y="${f(l.y)}" width="${f(l.w)}" height="${f(l.h)}" rx="3" fill="url(#${p}grass)"/>`
    }
  }
  g += lawns
  for (const ft of P.features) g += feature(p, ft, rnd)
  g += perimeter(P)

  let shadows = ""
  let trees = ""
  for (const t of P.trees) {
    shadows += `<ellipse cx="${f(t.x + t.r * 0.55)}" cy="${f(t.y + t.r * 0.7)}" rx="${f(t.r * 1.25)}" ry="${f(t.r * 1.05)}" fill="rgba(10,25,5,.28)"/>`
    const n = 3 + ((t.x * 7 + t.y * 3) & 1)
    for (let j = 0; j < n; j++) {
      const a = rnd() * Math.PI * 2
      const d = t.r * 0.45 * rnd()
      trees += `<circle cx="${f(t.x + Math.cos(a) * d)}" cy="${f(t.y + Math.sin(a) * d)}" r="${f(t.r * (0.6 + rnd() * 0.35))}" fill="url(#${p}tg${t.k})"/>`
    }
  }
  return g + shadows + trees
}

const cache = new Map<string, string>()

/** Memoised `buildScenery`: status edits reuse the same string (and DOM). */
export function getScenery(P: SitePlan, p: string): string {
  const key = `${p}|${P.seedKey}|${P.key}`
  let svg = cache.get(key)
  if (svg === undefined) {
    svg = buildScenery(P, p)
    if (cache.size > 8) cache.delete(cache.keys().next().value!)
    cache.set(key, svg)
  }
  return svg
}
