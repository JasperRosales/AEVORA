import * as THREE from "three"
import { mergeAll } from "./scene3d-geometry"
import type { Feature, Pt } from "./site-types"
import { GATE_PILLAR, GATE_PILLAR_W, GATE_SIGN_W, GATE_TOP } from "./site-wall"

/**
 * Buildings and structures for the 3D scene, low-poly but realistically
 * proportioned (1 unit ≈ 0.2 m).
 */

export const std = (
  color: string,
  extra: THREE.MeshStandardMaterialParameters = {}
) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra })

function mesh(
  geom: THREE.BufferGeometry,
  material: THREE.Material | THREE.Material[],
  x = 0,
  y = 0,
  z = 0
): THREE.Mesh {
  const m = new THREE.Mesh(geom, material)
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

/** Triangular prism roof of width w and height h, running `len` along z. */
function roof(w: number, h: number, len: number): THREE.BufferGeometry {
  const shape = new THREE.Shape([
    new THREE.Vector2(-w / 2, 0),
    new THREE.Vector2(w / 2, 0),
    new THREE.Vector2(0, h),
  ])
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: len,
    bevelEnabled: false,
  })
  g.translate(0, 0, -len / 2)
  return g
}

/** Cruciform chapel with a bell tower facing the entrance (south). */
export function chapel(scale: number): THREE.Group {
  const g = new THREE.Group()
  const wall = std("#efe6d6")
  const tile = std("#9c3f2b", { roughness: 0.7 })
  const dark = std("#3b4a5c", { roughness: 0.3, metalness: 0.2 })
  g.add(mesh(new THREE.BoxGeometry(34, 22, 84), wall, 0, 11, -4))
  g.add(mesh(roof(38, 15, 88), tile, 0, 22, -4))
  g.add(mesh(new THREE.BoxGeometry(80, 20, 22), wall, 0, 10, -3))
  const tr = mesh(roof(24, 12, 84), tile, 0, 20, -3)
  tr.rotation.y = Math.PI / 2
  g.add(tr)
  g.add(mesh(new THREE.BoxGeometry(16, 50, 16), wall, 0, 25, 44))
  const spire = mesh(new THREE.ConeGeometry(12, 22, 4), tile, 0, 61, 44)
  spire.rotation.y = Math.PI / 4
  g.add(spire)
  const gold = std("#d8b25a", { metalness: 0.6, roughness: 0.35 })
  g.add(mesh(new THREE.BoxGeometry(1.2, 9, 1.2), gold, 0, 76, 44))
  g.add(mesh(new THREE.BoxGeometry(5.5, 1.2, 1.2), gold, 0, 77.5, 44))
  g.add(mesh(new THREE.BoxGeometry(8, 13, 1), std("#4a2f22"), 0, 6.5, 52.5))
  g.add(mesh(new THREE.BoxGeometry(16, 1.2, 8), std("#d8d0c0"), 0, 0.6, 56))
  for (const side of [-1, 1]) {
    for (const z of [-36, -24, 10, 22])
      g.add(mesh(new THREE.BoxGeometry(0.6, 9, 4), dark, side * 17.2, 12, z))
  }
  g.scale.setScalar(scale)
  return g
}

export function fountain(r: number, water: THREE.Material): THREE.Group {
  const g = new THREE.Group()
  const stone = std("#d6cfbf")
  g.add(
    mesh(new THREE.CylinderGeometry(r, r * 1.04, 2.6, 40), stone, 0, 1.3, 0)
  )
  g.add(
    mesh(
      new THREE.CylinderGeometry(r * 0.88, r * 0.88, 0.3, 40),
      water,
      0,
      2.4,
      0
    )
  )
  g.add(
    mesh(new THREE.CylinderGeometry(r * 0.14, r * 0.2, 7, 16), stone, 0, 4, 0)
  )
  g.add(
    mesh(
      new THREE.CylinderGeometry(r * 0.45, r * 0.28, 1.4, 28),
      stone,
      0,
      7.6,
      0
    )
  )
  g.add(
    mesh(
      new THREE.CylinderGeometry(r * 0.4, r * 0.4, 0.3, 28),
      water,
      0,
      8.2,
      0
    )
  )
  const spray = new THREE.Mesh(
    new THREE.SphereGeometry(r * 0.16, 16, 12),
    new THREE.MeshStandardMaterial({
      color: "#eaf6fb",
      transparent: true,
      opacity: 0.55,
      roughness: 0.1,
    })
  )
  spray.position.y = 9.6
  g.add(spray)
  return g
}

export function gazebo(r: number): THREE.Group {
  const g = new THREE.Group()
  const white = std("#f3efe6")
  g.add(
    mesh(new THREE.CylinderGeometry(r, r, 1.4, 8), std("#cbbfa8"), 0, 0.7, 0)
  )
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    g.add(
      mesh(
        new THREE.CylinderGeometry(0.6, 0.6, 11, 8),
        white,
        Math.cos(a) * r * 0.86,
        6.9,
        Math.sin(a) * r * 0.86
      )
    )
  }
  g.add(
    mesh(
      new THREE.CylinderGeometry(r * 1.08, r * 1.08, 1, 8),
      white,
      0,
      12.6,
      0
    )
  )
  g.add(
    mesh(
      new THREE.ConeGeometry(r * 1.2, r * 0.9, 8),
      std("#7d3b26", { roughness: 0.65 }),
      0,
      13.1 + r * 0.45,
      0
    )
  )
  g.rotation.y = Math.PI / 8
  return g
}

/** A wall of apartment niches (columbarium), with a grid of marble plates. */
export function niches(
  f: Extract<Feature, { kind: "niches" }>,
  plate: THREE.Texture
): THREE.Group {
  const g = new THREE.Group()
  const H = 16
  const tex = plate.clone()
  tex.needsUpdate = true
  const along = f.vertical ? f.h : f.w
  tex.repeat.set(along / 6, H / 5.5)
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })
  const side = std("#d9d2c4")
  const mats = f.vertical
    ? [face, face, side, side, side, side]
    : [side, side, side, side, face, face]
  g.add(
    mesh(
      new THREE.BoxGeometry(f.w, H, f.h),
      mats,
      f.x + f.w / 2,
      H / 2,
      f.y + f.h / 2
    )
  )
  g.add(
    mesh(
      new THREE.BoxGeometry(f.w + 3, 1.4, f.h + 3),
      std("#b9b1a1"),
      f.x + f.w / 2,
      H + 0.7,
      f.y + f.h / 2
    )
  )
  return g
}

/** Box geometry turned by `angle` about y and moved to (x, y, z). */
function placedBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  angle = 0
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d)
  if (angle) g.rotateY(angle)
  g.translate(x, y, z)
  return g
}

function merged(list: THREE.BufferGeometry[], material: THREE.Material) {
  const g = mergeAll(list)
  return g ? mesh(g, material) : null
}

/**
 * Perimeter wall (about 2 m of rendered block on a plinth, with a coping)
 * and small piers, merged into a few meshes.
 */
export function perimeterWall(runs: Pt[][], piers: Pt[]): THREE.Group {
  const H = 10
  const T = 2.4
  const plinth: THREE.BufferGeometry[] = []
  const body: THREE.BufferGeometry[] = []
  const coping: THREE.BufferGeometry[] = []
  for (const run of runs) {
    for (let i = 0; i < run.length - 1; i++) {
      const a = run[i]
      const b = run[i + 1]
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      if (len < 0.01) continue
      const angle = -Math.atan2(b.y - a.y, b.x - a.x)
      const mx = (a.x + b.x) / 2
      const mz = (a.y + b.y) / 2
      // A little longer than the segment so curved runs close their joints.
      plinth.push(placedBox(len + T, 1.4, T + 0.9, mx, 0.7, mz, angle))
      body.push(placedBox(len + T * 0.4, H, T, mx, H / 2, mz, angle))
      coping.push(placedBox(len + T, 0.9, T + 1, mx, H + 0.45, mz, angle))
    }
  }
  for (const p of piers) {
    body.push(placedBox(4.4, H + 1.6, 4.4, p.x, (H + 1.6) / 2, p.y))
    coping.push(placedBox(5.4, 1, 5.4, p.x, H + 2.1, p.y))
  }
  const g = new THREE.Group()
  for (const m of [
    merged(plinth, std("#9d9483")),
    merged(body, std("#ece4d3")),
    merged(coping, std("#c3b9a5")),
  ])
    if (m) g.add(m)
  return g
}

/**
 * The cemetery's name in gold on a dark stone board, the same on both faces.
 * Long names wrap onto two lines when that lets the letters be larger.
 */
function signTexture(name: string, anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement("canvas")
  c.width = 1024
  c.height = 218
  const g = c.getContext("2d")!
  g.fillStyle = "#1e2a30"
  g.fillRect(0, 0, c.width, c.height)
  g.strokeStyle = "#c9a85c"
  g.lineWidth = 5
  g.strokeRect(16, 16, c.width - 32, c.height - 32)
  const font = (px: number) => `700 ${px}px Georgia, "Times New Roman", serif`
  const room = c.width * 0.84
  const fit = (lines: string[], max: number) => {
    g.font = font(max)
    const widest = Math.max(...lines.map((l) => g.measureText(l).width))
    return Math.min(max, Math.floor((max * room) / widest))
  }
  const text = name.toUpperCase()
  const words = text.split(/\s+/)
  let best = { lines: [text], px: fit([text], 96) }
  // Two lines: break where the longer line is shortest.
  g.font = font(66)
  let split: string[] | null = null
  let widest = Infinity
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")]
    const w = Math.max(...lines.map((l) => g.measureText(l).width))
    if (w < widest) [split, widest] = [lines, w]
  }
  if (split) {
    const px = fit(split, 66)
    if (px > best.px) best = { lines: split, px }
  }
  g.font = font(Math.max(20, best.px))
  g.fillStyle = "#e6c77f"
  g.textAlign = "center"
  g.textBaseline = "middle"
  const lh = best.px * 1.14
  best.lines.forEach((line, i) =>
    g.fillText(
      line,
      c.width / 2,
      c.height / 2 + 4 + (i - (best.lines.length - 1) / 2) * lh,
      room
    )
  )
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = anisotropy
  return tex
}

/** One iron gate leaf, hinged at the origin and running along +x. */
function gateLeaf(len: number, iron: THREE.Material): THREE.Mesh | null {
  const parts: THREE.BufferGeometry[] = []
  for (const y of [1.5, 7, 12.5])
    parts.push(placedBox(len, 0.7, 0.5, len / 2, y, 0))
  for (let x = 0.4; x < len; x += 2.2)
    parts.push(placedBox(0.4, 13.5, 0.4, x, 7.25, 0))
  return merged(parts, iron)
}

/**
 * The main entrance: two tall pillars with the name board between them over
 * the road, and iron gates swung open into the park.
 */
export function entrance(
  gate: Pt,
  name: string,
  anisotropy: number
): THREE.Group {
  const g = new THREE.Group()
  const cream = std("#f1ebdd")
  const trim = std("#c3b9a5")
  const P = GATE_PILLAR
  const W = GATE_PILLAR_W
  const top = GATE_TOP
  for (const side of [-1, 1]) {
    const x = side * P
    g.add(mesh(new THREE.BoxGeometry(W + 2, 2, W + 2), trim, x, 1, 0))
    g.add(mesh(new THREE.BoxGeometry(W, top - 2, W), cream, x, top / 2 + 1, 0))
    g.add(mesh(new THREE.BoxGeometry(W + 2, 1.6, W + 2), trim, x, top + 0.8, 0))
    g.add(mesh(new THREE.SphereGeometry(2.4, 16, 12), cream, x, top + 3.6, 0))
  }
  // Between the pillars: a beam, the name board on it and a trim on top.
  // One unit wider so the ends tuck into the pillars.
  const inner = GATE_SIGN_W + 1
  const beamTop = 24.6
  const boardH = 13
  g.add(mesh(new THREE.BoxGeometry(inner, 2.6, 4), trim, 0, beamTop - 1.3, 0))
  const board = new THREE.MeshStandardMaterial({
    map: signTexture(name || "Main Entrance", anisotropy),
    roughness: 0.45,
  })
  g.add(
    mesh(
      new THREE.BoxGeometry(inner, boardH, 1.4),
      [trim, trim, trim, trim, board, board],
      0,
      beamTop + boardH / 2,
      0
    )
  )
  g.add(
    mesh(
      new THREE.BoxGeometry(inner, 1, 2.6),
      trim,
      0,
      beamTop + boardH + 0.5,
      0
    )
  )
  // Gates open inward (north, −z): each leaf turns about its hinge post.
  const iron = std("#2c3136", { metalness: 0.55, roughness: 0.5 })
  const leafLen = P - W / 2 - 0.5
  for (const side of [-1, 1]) {
    const leaf = gateLeaf(leafLen, iron)
    if (!leaf) continue
    leaf.position.set(side * (P - W / 2), 0, -0.5)
    leaf.rotation.y = side < 0 ? 1.25 : Math.PI - 1.25
    g.add(leaf)
  }
  g.position.set(gate.x, 0, gate.y)
  return g
}
