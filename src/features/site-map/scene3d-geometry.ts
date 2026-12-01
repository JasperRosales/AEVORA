import * as THREE from "three"
import type { Pt } from "./site-types"

/**
 * Geometry helpers for the 3D scene. Plan (x, y) maps to world (x, height, y):
 * x east, y up, z south — so the camera, south of the park, looks north.
 */

/** Sets UVs from world x/z so textures tile seamlessly across meshes. */
export function worldUV(
  geom: THREE.BufferGeometry,
  size: number
): THREE.BufferGeometry {
  const pos = geom.getAttribute("position")
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / size
    uv[i * 2 + 1] = pos.getZ(i) / size
  }
  geom.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
  return geom
}

/** Flat strip along a centre line (roads, walks), lying at height `y`. */
export function ribbon(
  pts: Pt[],
  width: number,
  y: number,
  closed = false
): THREE.BufferGeometry {
  const n = pts.length
  const hw = width / 2
  const pos: number[] = []
  const idx: number[] = []
  const normal = (a: Pt, b: Pt) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
    return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l }
  }
  for (let i = 0; i < n; i++) {
    const nIn = closed || i > 0 ? normal(pts[(i - 1 + n) % n], pts[i]) : null
    const nOut = closed || i < n - 1 ? normal(pts[i], pts[(i + 1) % n]) : null
    const sum =
      nIn && nOut ? { x: nIn.x + nOut.x, y: nIn.y + nOut.y } : (nIn ?? nOut)!
    const sl = Math.hypot(sum.x, sum.y) || 1
    const ref = nOut ?? nIn!
    // Miter so joins keep the road's width, capped on hairpins.
    const k = 1 / Math.max(0.5, (sum.x * ref.x + sum.y * ref.y) / sl)
    const mx = (sum.x / sl) * k
    const my = (sum.y / sl) * k
    const p = pts[i]
    pos.push(p.x + mx * hw, y, p.y + my * hw, p.x - mx * hw, y, p.y - my * hw)
  }
  const segs = closed ? n : n - 1
  for (let i = 0; i < segs; i++) {
    const a = i * 2
    const b = ((i + 1) % n) * 2
    idx.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const geom = new THREE.BufferGeometry()
  geom.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  geom.setIndex(idx)
  geom.computeVertexNormals()
  // Strips may wind either way; force normals up so lighting is consistent.
  const nrm = geom.getAttribute("normal")
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0)
  return geom
}

/** Dashed centre-line pieces along a polyline. */
export function dashes(
  pts: Pt[],
  closed: boolean,
  y: number,
  dash = 7,
  gap = 9,
  width = 0.8
): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = []
  const list = closed ? [...pts, pts[0]] : pts
  let carry = 0
  for (let i = 0; i < list.length - 1; i++) {
    const a = list[i]
    const b = list[i + 1]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    let d = carry
    while (d < len) {
      const e = Math.min(len, d + dash)
      const t0 = d / len
      const t1 = e / len
      out.push(
        ribbon(
          [
            { x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 },
            { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 },
          ],
          width,
          y
        )
      )
      d += dash + gap
    }
    carry = d - len
  }
  return out
}

/** Flat polygon (lawn, water, island) at height `y`. */
export function flatShape(pts: Pt[], y: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.y)))
  const geom = new THREE.ShapeGeometry(shape, 1)
  geom.rotateX(-Math.PI / 2)
  geom.translate(0, y, 0)
  return geom
}

/** Polygon pushed outwards from its centroid (shorelines). */
export function grow(pts: Pt[], by: number): Pt[] {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length
  return pts.map((p) => {
    const d = Math.hypot(p.x - cx, p.y - cy) || 1
    return { x: p.x + ((p.x - cx) / d) * by, y: p.y + ((p.y - cy) / d) * by }
  })
}

/** Merges many small geometries (same material) into one draw call. */
export function mergeAll(
  list: THREE.BufferGeometry[]
): THREE.BufferGeometry | null {
  if (!list.length) return null
  let vertexCount = 0
  for (const g of list) vertexCount += g.getAttribute("position").count
  const pos = new Float32Array(vertexCount * 3)
  const nrm = new Float32Array(vertexCount * 3)
  const idx: number[] = []
  let v = 0
  for (const g of list) {
    const p = g.getAttribute("position")
    const nn = g.getAttribute("normal")
    pos.set(p.array as Float32Array, v * 3)
    if (nn) nrm.set(nn.array as Float32Array, v * 3)
    if (g.index)
      for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + v)
    else for (let i = 0; i < p.count; i++) idx.push(i + v)
    v += p.count
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3))
  out.setAttribute("normal", new THREE.BufferAttribute(nrm, 3))
  out.setIndex(idx)
  return out
}

/** Repeating texture from a canvas tile; UVs come from `worldUV`. */
export function canvasTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = anisotropy
  return tex
}
