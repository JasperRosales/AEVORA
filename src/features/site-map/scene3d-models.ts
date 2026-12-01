import * as THREE from "three"
import { std } from "./scene3d-buildings"
import { sceneQuality } from "./site-quality"
import { hashString, PW, seededRandom } from "./site-sections"
import type { CarPark, Feature, PlacedPlot, Tree } from "./site-types"

/**
 * Low-poly but realistically proportioned models (1 unit ≈ 0.2 m: a plot is
 * about 2.4 × 2.8 m). Repeated objects are instanced so a park with a
 * thousand plots and trees stays a handful of draw calls.
 */

function instanced(
  geom: THREE.BufferGeometry,
  material: THREE.Material,
  count: number
): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geom, material, Math.max(1, count))
  m.count = count
  m.castShadow = true
  m.receiveShadow = true
  return m
}

const tmp = new THREE.Object3D()
const tmpColor = new THREE.Color()

function put(
  m: THREE.InstancedMesh,
  i: number,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  color?: string,
  jitter = 0
) {
  tmp.position.set(x, y, z)
  tmp.rotation.set(0, 0, 0)
  tmp.scale.set(sx, sy, sz)
  tmp.updateMatrix()
  m.setMatrixAt(i, tmp.matrix)
  if (color) {
    tmpColor.set(color)
    if (jitter) tmpColor.offsetHSL(0, 0, jitter)
    m.setColorAt(i, tmpColor)
  }
}

/**
 * Trunks plus overlapping canopy clumps per tree. On light devices the
 * clumps are simpler and fewer, and trees outside the wall cast no shadow
 * (most of the shadow pass), so they go in meshes of their own.
 */
export function trees(list: Tree[], seedKey: string): THREE.Object3D[] {
  const q = sceneQuality
  const rnd = seededRandom(hashString(`${seedKey}:trees3d`))
  const shades = ["#2f5f22", "#264f1d", "#3b6d29", "#4a6a24"]
  const [lo, hi] = q.canopyClumps
  const blobs = list.map(() => lo + ((rnd() * (hi - lo + 1)) | 0))
  const groups = q.outerTreeShadows
    ? [list.map((_, i) => i)]
    : [
        list.flatMap((t, i) => (t.inside ? [i] : [])),
        list.flatMap((t, i) => (t.inside ? [] : [i])),
      ]
  const trunkGeom = new THREE.CylinderGeometry(1, 1.5, 1, q.lite ? 5 : 7)
  const canopyGeom = q.lite
    ? new THREE.DodecahedronGeometry(1, 0)
    : new THREE.IcosahedronGeometry(1, 1)
  const trunkMat = std("#4b3826")
  const canopyMat = std("#ffffff", { roughness: 1, flatShading: true })

  // Positions are drawn in list order, so both splits place trees alike.
  const placed = list.map((t, i) => {
    const trunkH = t.r * 1.15
    const clumps = Array.from({ length: blobs[i] }, (_, j) => {
      const up = j / (blobs[i] - 1)
      const a = rnd() * Math.PI * 2
      const d = t.r * (0.55 - up * 0.4) * (0.6 + rnd() * 0.4)
      const s = t.r * (0.5 + rnd() * 0.22) * (1 - up * 0.25)
      return {
        x: t.x + Math.cos(a) * d,
        y: trunkH + t.r * (0.35 + up * 0.85),
        z: t.y + Math.sin(a) * d,
        s,
        jitter: (up - 0.5) * 0.07 + (rnd() - 0.5) * 0.05,
      }
    })
    return { t, trunkH, clumps }
  })

  return groups.flatMap((idx, g) => {
    if (idx.length === 0) return []
    const shadows = g === 0
    const trunks = instanced(trunkGeom, trunkMat, idx.length)
    const canopy = instanced(
      canopyGeom,
      canopyMat,
      idx.reduce((s, i) => s + blobs[i], 0)
    )
    trunks.castShadow = canopy.castShadow = shadows
    let c = 0
    idx.forEach((i, n) => {
      const { t, trunkH, clumps } = placed[i]
      put(trunks, n, t.x, trunkH / 2, t.y, t.r * 0.08, trunkH, t.r * 0.08)
      for (const b of clumps)
        put(
          canopy,
          c++,
          b.x,
          b.y,
          b.z,
          b.s,
          b.s * 0.82,
          b.s,
          shades[t.k],
          b.jitter
        )
    })
    return [trunks, canopy]
  })
}

const GRANITE = ["#d9d6cf", "#bdb8ae", "#8f8c86", "#e8e4dc", "#6f6d69"]
const FLOWER = ["#ff6f91", "#ffd25e", "#ffffff", "#c45ad6"]

/** Headstones on occupied plots, shaped by plot type, with some flowers. */
export function headstones(plots: PlacedPlot[]): THREE.Object3D[] {
  const occupied = plots.filter((p) => p.status === "Occupied")
  const kind = (p: PlacedPlot) =>
    p.category === "Typical Block"
      ? "marker"
      : p.category === "Special Premium Plot"
        ? "cross"
        : "slab"
  const count = (k: string) => occupied.filter((p) => kind(p) === k).length
  const stone = std("#ffffff", { roughness: 0.55 })
  const markers = instanced(
    new THREE.BoxGeometry(1, 1, 1),
    stone,
    count("marker")
  )
  const slabs = instanced(new THREE.BoxGeometry(1, 1, 1), stone, count("slab"))
  const crossV = instanced(
    new THREE.BoxGeometry(1, 1, 1),
    stone,
    count("cross")
  )
  const crossH = instanced(
    new THREE.BoxGeometry(1, 1, 1),
    stone,
    count("cross")
  )
  const bases = instanced(
    new THREE.BoxGeometry(1, 1, 1),
    stone,
    count("slab") + count("cross")
  )
  const flowers = instanced(
    new THREE.SphereGeometry(1, 8, 6),
    std("#ffffff", { roughness: 0.6 }),
    occupied.length
  )
  const n = { marker: 0, slab: 0, cross: 0, base: 0, flower: 0 }
  const top = 1.6
  for (const p of occupied) {
    const h = hashString(p.id)
    const color = GRANITE[h % GRANITE.length]
    const cx = p.x + PW / 2
    const z = p.y + 2.8
    const k = kind(p)
    if (k === "marker")
      put(markers, n.marker++, cx, top + 0.3, z + 0.6, 7, 0.6, 3.4, color)
    else {
      put(bases, n.base++, cx, top + 0.35, z, 8.4, 0.7, 2.6, color, -0.05)
      if (k === "slab")
        put(slabs, n.slab++, cx, top + 3.4, z, 7, 5.6, 1.3, color)
      else {
        put(crossV, n.cross, cx, top + 4.6, z, 1.4, 8, 1.4, color)
        put(crossH, n.cross++, cx, top + 6.2, z, 5.2, 1.4, 1.4, color)
      }
    }
    if (h % 3 === 0)
      put(
        flowers,
        n.flower++,
        p.x + 3 + ((h >> 3) % 6),
        top + 0.5,
        p.y + 8.5,
        0.9,
        0.9,
        0.9,
        FLOWER[(h >> 5) % 4]
      )
  }
  flowers.count = n.flower
  return [markers, slabs, crossV, crossH, bases, flowers]
}

/** Flowerbed soil discs plus their blooms. */
export function flowerbeds(
  beds: Extract<Feature, { kind: "flowerbed" }>[],
  seedKey: string
): THREE.Object3D[] {
  const rnd = seededRandom(hashString(`${seedKey}:beds3d`))
  const soil = instanced(
    new THREE.CylinderGeometry(1, 1.06, 1, 16),
    std("#5e4130"),
    beds.length
  )
  const blooms = instanced(
    new THREE.SphereGeometry(1, 8, 6),
    std("#ffffff", { roughness: 0.6 }),
    beds.length * 9
  )
  const colours = ["#e86a8a", "#f2c14e", "#f4f0e6", "#c45ad6", "#ff8a3d"]
  let b = 0
  beds.forEach((f, i) => {
    put(soil, i, f.x, 0.9, f.y, f.r, 1.2, f.r)
    for (let j = 0; j < 9; j++) {
      const a = rnd() * Math.PI * 2
      const d = rnd() * f.r * 0.75
      put(
        blooms,
        b++,
        f.x + Math.cos(a) * d,
        1.9 + rnd() * 0.6,
        f.y + Math.sin(a) * d,
        1.1,
        1.1,
        1.1,
        colours[(rnd() * colours.length) | 0]
      )
    }
  })
  return [soil, blooms]
}

export function cars(parks: CarPark[]): THREE.Object3D[] {
  const list = parks.flatMap((p) => p.cars)
  const body = instanced(
    new THREE.BoxGeometry(1, 1, 1),
    std("#ffffff", { roughness: 0.35, metalness: 0.4 }),
    list.length
  )
  const cabin = instanced(
    new THREE.BoxGeometry(1, 1, 1),
    std("#1f2833", { roughness: 0.15, metalness: 0.5 }),
    list.length
  )
  list.forEach((c, i) => {
    put(body, i, c.x + 2.9, 1.6, c.y + 5.5, 5.8, 2.2, 11, c.color)
    put(cabin, i, c.x + 2.9, 3.4, c.y + 5.2, 4.8, 1.6, 5.6)
  })
  return [body, cabin]
}
