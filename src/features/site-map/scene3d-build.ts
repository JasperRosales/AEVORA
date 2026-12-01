import * as THREE from "three"
import { Sky } from "three/examples/jsm/objects/Sky.js"
import {
  canvasTexture,
  dashes,
  flatShape,
  grow,
  mergeAll,
  ribbon,
  worldUV,
} from "./scene3d-geometry"
import * as Bld from "./scene3d-buildings"
import * as M from "./scene3d-models"
import { mapCategoryColor, mapStatusColor, type MapLayer } from "./site-palette"
import { PH, PW } from "./site-sections"
import { sceneQuality } from "./site-quality"
import { solidTile } from "./site-textures"
import type { Feature, PlacedPlot, SitePlan } from "./site-types"

export interface Scene3D {
  scene: THREE.Scene
  plotMesh: THREE.InstancedMesh
  plotIds: string[]
  center: THREE.Vector3
  size: number
  /** Re-colours plots and rebuilds headstones after status/filter changes. */
  update(
    plots: PlacedPlot[],
    layer: MapLayer,
    visibleIds: Set<string> | null
  ): void
  dispose(): void
}

const SUN_ELEVATION = 38
const SUN_AZIMUTH = 145

function nichePlate(): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = 64
  c.height = 64
  const g = c.getContext("2d")!
  g.fillStyle = "#cfc7b6"
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = "#ece7dc"
  g.fillRect(3, 3, 58, 58)
  g.fillStyle = "#9a917f"
  g.fillRect(22, 26, 20, 3)
  g.fillRect(26, 32, 12, 2)
  return c
}

/** Builds the full 3D park for a plan. Call `dispose()` when done. */
export function buildScene3D(
  plan: SitePlan,
  renderer: THREE.WebGLRenderer
): Scene3D {
  const scene = new THREE.Scene()
  const B = plan.bounds
  const size = Math.max(B.w, B.h)
  const center = new THREE.Vector3(B.x + B.w / 2, 0, B.y + B.h / 2)
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const textures: THREE.Texture[] = []
  const tex = (kind: "grass" | "asphalt" | "gravel", base: string) => {
    const t = canvasTexture(solidTile(kind, base), aniso)
    textures.push(t)
    return t
  }
  const surface = (
    kind: "grass" | "asphalt" | "gravel",
    base: string,
    roughness = 0.95
  ) => new THREE.MeshStandardMaterial({ map: tex(kind, base), roughness })
  const add = (geom: THREE.BufferGeometry, material: THREE.Material) => {
    const m = new THREE.Mesh(geom, material)
    m.receiveShadow = true
    scene.add(m)
    return m
  }
  /** Merges same-material pieces into one mesh; `uv` = world tile size. */
  const addMerged = (
    list: THREE.BufferGeometry[],
    material: THREE.Material,
    uv?: number
  ) => {
    const g = mergeAll(list)
    return g ? add(uv ? worldUV(g, uv) : g, material) : null
  }

  // Sky, image-based lighting from the same sky, sun and fog.
  const sunDir = new THREE.Vector3().setFromSphericalCoords(
    1,
    THREE.MathUtils.degToRad(90 - SUN_ELEVATION),
    THREE.MathUtils.degToRad(SUN_AZIMUTH)
  )
  // The sky never changes, so its scattering shader runs once into a cube
  // texture that is both the backdrop and the source of reflections,
  // rather than over every sky pixel on every frame.
  const sky = new Sky()
  const u = sky.material.uniforms
  u.turbidity.value = 5
  u.rayleigh.value = 1.4
  u.mieCoefficient.value = 0.004
  u.mieDirectionalG.value = 0.82
  u.sunPosition.value.copy(sunDir)
  sky.scale.setScalar(100)
  const skyScene = new THREE.Scene()
  skyScene.add(sky)
  const hdr =
    renderer.extensions.has("EXT_color_buffer_half_float") ||
    renderer.extensions.has("EXT_color_buffer_float")
  const skyTarget = new THREE.WebGLCubeRenderTarget(sceneQuality.skyFace, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
  })
  new THREE.CubeCamera(1, 1000, skyTarget).update(renderer, skyScene)
  sky.geometry.dispose()
  sky.material.dispose()
  scene.background = skyTarget.texture
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = pmrem.fromCubemap(skyTarget.texture).texture
  scene.environment = env
  scene.environmentIntensity = 0.3
  // Haze only far beyond the park: depth cue without washing out colours.
  scene.fog = new THREE.Fog("#c9d7e0", size * 2.4, size * 7)

  scene.add(new THREE.HemisphereLight("#d9e9ff", "#3e5230", 0.4))
  const sun = new THREE.DirectionalLight("#fff0d4", 3.1)
  sun.position.copy(center).addScaledVector(sunDir, size)
  sun.target.position.copy(center)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(sceneQuality.shadowMapSize)
  const s = size * 0.62
  Object.assign(sun.shadow.camera, {
    left: -s,
    right: s,
    top: s,
    bottom: -s,
    near: 1,
    far: size * 3,
  })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.6
  sun.shadow.radius = 2.5
  scene.add(sun, sun.target)

  // Ground: countryside, distant hills, then the park lawn inside the wall.
  const ground = new THREE.PlaneGeometry(size * 10, size * 10)
  ground.rotateX(-Math.PI / 2)
  ground.translate(center.x, -0.05, center.z)
  add(worldUV(ground, 48), surface("grass", "#3f6d2b"))
  // Distant hills, merged into one mesh (one draw call).
  const hills: THREE.BufferGeometry[] = []
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + (i % 3) * 0.2
    const d = size * (1.9 + (i % 4) * 0.25)
    const hill = sceneQuality.lite
      ? new THREE.SphereGeometry(size * (0.4 + (i % 5) * 0.06), 16, 8)
      : new THREE.SphereGeometry(size * (0.4 + (i % 5) * 0.06), 24, 12)
    hill.scale(1, 0.16 + (i % 3) * 0.04, 1)
    hill.translate(
      center.x + Math.cos(a) * d,
      -size * 0.04,
      center.z + Math.sin(a) * d
    )
    hills.push(hill)
  }
  scene.add(
    new THREE.Mesh(
      mergeAll(hills)!,
      new THREE.MeshStandardMaterial({ color: "#46703a", roughness: 1 })
    )
  )
  add(worldUV(flatShape(plan.boundary, 0.02), 48), surface("grass", "#679541"))

  const water = new THREE.MeshStandardMaterial({
    color: "#2b6c8c",
    roughness: 0.05,
    metalness: 0.2,
    envMapIntensity: 1.4,
  })
  const sand = new THREE.MeshStandardMaterial({
    color: "#d3c49b",
    roughness: 1,
  })
  for (const w of plan.water) {
    add(flatShape(grow(w, 4.5), 0.06), sand)
    add(flatShape(w, 0.1), water)
  }
  const lawn = surface("grass", "#6fa246")
  for (const isl of plan.islands) add(worldUV(flatShape(isl, 0.14), 48), lawn)

  const gravel = surface("gravel", "#cdbf9d")
  addMerged(
    plan.walks.map((w) => ribbon(w.pts, w.width, 0.18, w.closed)),
    gravel,
    14
  )
  const disc = (x: number, z: number, r: number, y: number) => {
    const d = new THREE.CircleGeometry(r, 56)
    d.rotateX(-Math.PI / 2)
    d.translate(x, y, z)
    return d
  }
  const turns = plan.plazas.filter((z) => z.surface === "asphalt")
  addMerged(
    [
      ...plan.roads.map((r) => ribbon(r.pts, r.width + 4, 0.22, r.closed)),
      // Turning-circle kerbs sit with the road kerbs, under the asphalt.
      ...turns.map((z) => disc(z.x, z.y, z.r + 2, 0.22)),
    ],
    new THREE.MeshStandardMaterial({ color: "#c9c4b3", roughness: 0.9 })
  )
  const asphalt = surface("asphalt", "#6c6f6b", 0.88)
  addMerged(
    plan.roads.map((r) => ribbon(r.pts, r.width, 0.26, r.closed)),
    asphalt,
    16
  )
  addMerged(
    plan.roads
      .filter((r) => r.dashed)
      .flatMap((r) => dashes(r.pts, !!r.closed, 0.3)),
    new THREE.MeshStandardMaterial({ color: "#efe9d2", roughness: 0.8 })
  )

  const paving = surface("gravel", "#d8d1c3", 0.8)
  // Turning circles cover the centre-line dashes where the road ends.
  addMerged(
    turns.map((z) => disc(z.x, z.y, z.r, 0.32)),
    asphalt,
    16
  )
  plan.plazas
    .filter((z) => z.surface !== "asphalt")
    .forEach((z, i) => {
      add(
        worldUV(
          disc(z.x, z.y, z.r, 0.32 + i * 0.02),
          z.surface === "lawn" ? 48 : 14
        ),
        z.surface === "lawn" ? lawn : z.surface === "gravel" ? gravel : paving
      )
    })
  for (const c of plan.carParks) {
    const lot = new THREE.PlaneGeometry(c.w, c.h)
    lot.rotateX(-Math.PI / 2)
    lot.translate(c.x + c.w / 2, 0.3, c.y + c.h / 2)
    add(worldUV(lot, 16), asphalt)
  }

  // Section beds: gravel slab, clipped hedge, raised lawn blocks.
  const beds: THREE.BufferGeometry[] = []
  const hedges: THREE.BufferGeometry[] = []
  const lawns: THREE.BufferGeometry[] = []
  const box = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number
  ) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
  for (const sct of plan.sections) {
    const { x, y, w, h } = sct.bed
    beds.push(box(w, 0.9, h, x + w / 2, 0.45, y + h / 2))
    hedges.push(
      box(w, 3.2, 2.6, x + w / 2, 1.6, y + 1.3),
      box(w, 3.2, 2.6, x + w / 2, 1.6, y + h - 1.3),
      box(2.6, 3.2, h - 5.2, x + 1.3, 1.6, y + h / 2),
      box(2.6, 3.2, h - 5.2, x + w - 1.3, 1.6, y + h / 2)
    )
    for (const l of sct.lawns)
      lawns.push(box(l.w, 0.4, l.h, l.x + l.w / 2, 1.1, l.y + l.h / 2))
  }
  addMerged(beds, gravel, 14)
  const hedgeMesh = addMerged(hedges, surface("grass", "#2f5a26"), 20)
  if (hedgeMesh) hedgeMesh.castShadow = true
  addMerged(lawns, lawn, 48)

  // Plots: one instanced slab each, coloured by the active layer.
  const plotMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(PW - 0.8, 0.5, PH - 0.8),
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.6,
      envMapIntensity: 0.6,
    }),
    Math.max(1, plan.plots.length)
  )
  plotMesh.count = plan.plots.length
  plotMesh.receiveShadow = true
  const o = new THREE.Object3D()
  plan.plots.forEach((p, i) => {
    o.position.set(p.x + PW / 2, 1.5, p.y + PH / 2)
    o.updateMatrix()
    plotMesh.setMatrixAt(i, o.matrix)
  })
  scene.add(plotMesh)

  // Buildings and features.
  const plate = canvasTexture(nichePlate(), aniso)
  textures.push(plate)
  const flowerbeds: Extract<Feature, { kind: "flowerbed" }>[] = []
  for (const f of plan.features) {
    if (f.kind === "flowerbed") {
      flowerbeds.push(f)
      continue
    }
    const model =
      f.kind === "chapel"
        ? Bld.chapel(f.scale)
        : f.kind === "fountain"
          ? Bld.fountain(f.r, water)
          : f.kind === "gazebo"
            ? Bld.gazebo(f.r)
            : Bld.niches(f, plate)
    if (f.kind !== "niches")
      model.position.set(f.x, f.kind === "gazebo" ? 0.16 : 0.35, f.y)
    scene.add(model)
  }
  for (const obj of [
    ...M.flowerbeds(flowerbeds, plan.seedKey),
    ...M.trees(plan.trees, plan.seedKey),
    ...M.cars(plan.carParks),
    Bld.perimeterWall(plan.walls, plan.piers),
    Bld.entrance(plan.gate, plan.name, aniso),
  ])
    scene.add(obj)

  let stones: THREE.Object3D[] = []
  const plotIds = plan.plots.map((p) => p.id)
  const color = new THREE.Color()
  const dimTo = new THREE.Color("#56604f")
  const grass = new THREE.Color("#6e9e46")

  return {
    scene,
    plotMesh,
    plotIds,
    center,
    size,
    update(plots, layer, visibleIds) {
      for (const st of stones) {
        scene.remove(st)
        disposeObject(st)
      }
      stones = M.headstones(plots)
      for (const st of stones) scene.add(st)
      const byId = new Map(plots.map((p) => [p.id, p]))
      plotIds.forEach((id, i) => {
        const p = byId.get(id)
        if (!p) return
        if (layer === "aerial")
          color.copy(grass).offsetHSL(0, 0, ((i * 37) % 7) * 0.006 - 0.02)
        else
          color.set(
            layer === "type"
              ? mapCategoryColor[p.category]
              : mapStatusColor[p.status]
          )
        if (visibleIds && !visibleIds.has(id)) color.lerp(dimTo, 0.78)
        plotMesh.setColorAt(i, color)
      })
      if (plotMesh.instanceColor) plotMesh.instanceColor.needsUpdate = true
    },
    dispose() {
      disposeObject(scene)
      for (const t of textures) t.dispose()
      env.dispose()
      pmrem.dispose()
      skyTarget.dispose()
    },
  }
}

function disposeObject(root: THREE.Object3D) {
  root.traverse((obj) => {
    const m = obj as THREE.Mesh
    if (!m.isMesh) return
    m.geometry?.dispose()
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    for (const mat of mats) {
      ;(mat as THREE.MeshStandardMaterial).map?.dispose()
      mat.dispose()
    }
  })
}
