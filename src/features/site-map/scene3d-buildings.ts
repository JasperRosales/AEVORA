import * as THREE from "three"
import type { Feature, Pt } from "./site-types"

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

/** Boundary wall in segments, open at the gate, with gate pillars and lintel. */
export function boundaryWall(pts: Pt[], gate: Pt): THREE.Group {
  const g = new THREE.Group()
  const stone = std("#d9d3c2")
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const mx = (a.x + b.x) / 2
    const my = (a.y + b.y) / 2
    if (Math.abs(my - gate.y) < 6 && Math.abs(mx - gate.x) < 44) continue
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const w = mesh(new THREE.BoxGeometry(len + 1.6, 7, 1.8), stone, mx, 3.5, my)
    w.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x)
    g.add(w)
  }
  const pillar = std("#efe9da")
  for (const side of [-1, 1])
    g.add(
      mesh(
        new THREE.BoxGeometry(7, 13, 7),
        pillar,
        gate.x + side * 34,
        6.5,
        gate.y
      )
    )
  g.add(mesh(new THREE.BoxGeometry(76, 3, 4), pillar, gate.x, 14, gate.y))
  return g
}
