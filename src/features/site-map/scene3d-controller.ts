import * as THREE from "three"
import { MapControls } from "three/examples/jsm/controls/MapControls.js"
import { buildScene3D, type Scene3D } from "./scene3d-build"
import { groundFootprint } from "./scene3d-overlay"
import type { MapLayer } from "./site-palette"
import { PH, PW } from "./site-sections"
import type { PlacedPlot, Pt, SitePlan } from "./site-types"

const FOV = 38
const TILT = 0.95
const TOP = 0.001
/** A sign this wide on screen is legible, so its floating label steps aside. */
const SIGN_READABLE_PX = 240
const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

interface Callbacks {
  onTap: (id: string | null) => void
  onHover: (id: string | null, clientX: number, clientY: number) => void
  onFootprint: (pts: Pt[]) => void
}

interface Pose {
  target: THREE.Vector3
  radius: number
  phi: number
  theta: number
}

/**
 * Owns the WebGL renderer, camera, controls and render loop for the 3D map,
 * outside React. It renders only when something changed.
 */
export class SiteScene {
  private renderer: THREE.WebGLRenderer
  private camera: THREE.PerspectiveCamera
  private controls: MapControls
  private s3d: Scene3D | null = null
  private plan: SitePlan | null = null
  private raf = 0
  private dirty = true
  private anim: { from: Pose; to: Pose; t0: number; dur: number } | null = null
  private ray = new THREE.Raycaster()
  private frame = new THREE.Group()
  private labels: {
    el: HTMLDivElement
    pos: THREE.Vector3
    sign?: number
  }[] = []
  private pin: HTMLDivElement
  private pinPos: THREE.Vector3 | null = null
  private down: { x: number; y: number; t: number } | null = null
  private hoverAt: { x: number; y: number } | null = null
  private lastFoot = 0
  top = false

  private host: HTMLElement
  private labelLayer: HTMLElement
  private cb: Callbacks

  constructor(host: HTMLElement, labelLayer: HTMLElement, cb: Callbacks) {
    this.host = host
    this.labelLayer = labelLayer
    this.cb = cb
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.88
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.domElement.className =
      "block h-full w-full touch-none outline-none"
    host.prepend(this.renderer.domElement)
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 100000)
    this.controls = new MapControls(this.camera, this.renderer.domElement)
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.1,
      screenSpacePanning: false,
      maxPolarAngle: 1.32,
      zoomToCursor: true,
    })
    this.controls.addEventListener("start", () => (this.anim = null))
    this.controls.addEventListener("change", () => (this.dirty = true))

    const white = new THREE.MeshBasicMaterial({ color: "#ffffff" })
    for (const [w, d, x, z] of [
      [PW + 3, 1.2, 0, -PH / 2 - 1],
      [PW + 3, 1.2, 0, PH / 2 + 1],
      [1.2, PH + 3, -PW / 2 - 1, 0],
      [1.2, PH + 3, PW / 2 + 1, 0],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 1.2, d), white)
      bar.position.set(x, 0, z)
      this.frame.add(bar)
    }
    this.frame.visible = false
    this.pin = document.createElement("div")
    this.pin.className = "sm3-pin"
    this.labelLayer.append(this.pin)

    const el = this.renderer.domElement
    el.addEventListener("pointerdown", this.onDown)
    el.addEventListener("pointerup", this.onUp)
    el.addEventListener("pointermove", this.onMove)
    el.addEventListener("pointerleave", this.onLeave)
    el.addEventListener("contextmenu", (e) => e.preventDefault())
    this.loop()
  }

  setPlan(plan: SitePlan) {
    const reframe =
      !this.plan ||
      this.plan.seedKey !== plan.seedKey ||
      this.plan.key !== plan.key
    if (reframe) {
      this.s3d?.dispose()
      this.s3d = buildScene3D(plan, this.renderer)
      this.s3d.scene.add(this.frame)
      this.controls.maxDistance = this.s3d.size * 2
      this.controls.minDistance = 25
      this.camera.far = this.s3d.size * 60
      this.camera.updateProjectionMatrix()
      this.buildLabels(plan)
    }
    this.plan = plan
    if (reframe) this.home(false)
    this.dirty = true
  }

  paint(plots: PlacedPlot[], layer: MapLayer, visible: Set<string> | null) {
    this.s3d?.update(plots, layer, visible)
    this.dirty = true
  }

  select(plot: PlacedPlot | null) {
    this.frame.visible = !!plot
    this.pinPos = null
    this.pin.style.display = "none"
    if (plot) {
      this.frame.position.set(plot.x + PW / 2, 1.9, plot.y + PH / 2)
      this.pinPos = new THREE.Vector3(plot.x + PW / 2, 10, plot.y + PH / 2)
      this.pin.textContent = plot.label
    }
    this.dirty = true
  }

  private pose(): Pose {
    const off = this.camera.position.clone().sub(this.controls.target)
    const sph = new THREE.Spherical().setFromVector3(off)
    return {
      target: this.controls.target.clone(),
      radius: sph.radius,
      phi: sph.phi,
      theta: sph.theta,
    }
  }

  private go(to: Pose, animate: boolean) {
    if (
      !animate ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      this.anim = null
      this.apply(to)
      return
    }
    const from = this.pose()
    let dTheta = to.theta - from.theta
    dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta))
    this.anim = {
      from,
      to: { ...to, theta: from.theta + dTheta },
      t0: performance.now(),
      dur: 750,
    }
  }

  private apply(p: Pose) {
    this.controls.target.copy(p.target)
    this.camera.position
      .copy(p.target)
      .add(new THREE.Vector3().setFromSphericalCoords(p.radius, p.phi, p.theta))
    this.camera.lookAt(p.target)
    this.dirty = true
  }

  /** Frames the whole park, tilted (or straight down in top view). */
  home(animate = true) {
    if (!this.plan) return
    const B = this.plan.bounds
    const aspect = this.camera.aspect || 1.5
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    const span = Math.max(
      B.h * (this.top ? 1 : 0.78),
      (B.w / aspect) * (this.top ? 1 : 0.92)
    )
    this.go(
      {
        target: new THREE.Vector3(
          B.x + B.w / 2,
          0,
          B.y + B.h / 2 + (this.top ? 0 : B.h * 0.04)
        ),
        radius: (span / 2 / half) * 1.04,
        phi: this.top ? TOP : TILT,
        theta: 0,
      },
      animate
    )
  }

  setTop(top: boolean) {
    this.top = top
    const p = this.pose()
    this.go({ ...p, phi: top ? TOP : TILT, theta: top ? 0 : p.theta }, true)
  }

  flyTo(x: number, y: number) {
    const p = this.pose()
    this.go(
      {
        ...p,
        target: new THREE.Vector3(x, 0, y),
        radius: Math.min(p.radius, 150),
      },
      true
    )
  }

  centerOn(x: number, y: number) {
    this.go({ ...this.pose(), target: new THREE.Vector3(x, 0, y) }, false)
  }

  zoomBy(factor: number) {
    const p = this.pose()
    const r = THREE.MathUtils.clamp(
      p.radius * factor,
      this.controls.minDistance,
      this.controls.maxDistance
    )
    this.go({ ...p, radius: r }, true)
  }

  panBy(dx: number, dy: number) {
    const p = this.pose()
    const k = p.radius / 900
    const fwd = new THREE.Vector3(-Math.sin(p.theta), 0, -Math.cos(p.theta))
    const right = new THREE.Vector3(Math.cos(p.theta), 0, -Math.sin(p.theta))
    const target = p.target
      .clone()
      .addScaledVector(right, dx * k)
      .addScaledVector(fwd, -dy * k)
    this.go({ ...p, target }, true)
  }

  resize() {
    const w = this.host.clientWidth
    const h = this.host.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.dirty = true
  }

  private buildLabels(plan: SitePlan) {
    for (const l of this.labels) l.el.remove()
    this.labels = plan.labels.map((l) => {
      const el = document.createElement("div")
      el.className = "sm3-label"
      el.textContent = l.text
      el.style.background = l.tone
      this.labelLayer.append(el)
      const at = l.at ?? { x: l.x, y: l.y, h: 6 }
      return { el, pos: new THREE.Vector3(at.x, at.h, at.y), sign: l.sign }
    })
  }

  /** Screen width in pixels of a level span `width` long centred on `pos`. */
  private onScreenWidth(pos: THREE.Vector3, width: number, w: number): number {
    const a = new THREE.Vector3(pos.x - width / 2, pos.y, pos.z)
    const b = new THREE.Vector3(pos.x + width / 2, pos.y, pos.z)
    a.project(this.camera)
    b.project(this.camera)
    if (a.z > 1 || b.z > 1) return 0
    return (Math.hypot(b.x - a.x, b.y - a.y) / 2) * w
  }

  private project(
    pos: THREE.Vector3,
    el: HTMLElement,
    w: number,
    h: number
  ): boolean {
    const v = pos.clone().project(this.camera)
    const visible = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2
    el.style.display = visible ? "" : "none"
    if (visible)
      el.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -100%)`
    return visible
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)
    if (this.anim) {
      const a = this.anim
      const t = ease(Math.min(1, (performance.now() - a.t0) / a.dur))
      this.apply({
        target: a.from.target.clone().lerp(a.to.target, t),
        radius: Math.exp(
          THREE.MathUtils.lerp(
            Math.log(a.from.radius),
            Math.log(a.to.radius),
            t
          )
        ),
        phi: THREE.MathUtils.lerp(a.from.phi, a.to.phi, t),
        theta: THREE.MathUtils.lerp(a.from.theta, a.to.theta, t),
      })
      if (t >= 1) this.anim = null
    }
    if (this.controls.update()) this.dirty = true
    if (this.hoverAt) this.hover()
    if (!this.dirty || !this.s3d) return
    this.dirty = false
    this.renderer.render(this.s3d.scene, this.camera)
    const w = this.host.clientWidth
    const h = this.host.clientHeight
    for (const l of this.labels) {
      if (l.sign && this.onScreenWidth(l.pos, l.sign, w) > SIGN_READABLE_PX)
        l.el.style.display = "none"
      else this.project(l.pos, l.el, w, h)
    }
    if (this.pinPos) this.project(this.pinPos, this.pin, w, h)
    const now = performance.now()
    if (now - this.lastFoot > 120) {
      this.lastFoot = now
      this.cb.onFootprint(this.footprint())
    }
  }

  /** Where the screen corners meet the ground, for the overview inset. */
  private footprint(): Pt[] {
    return groundFootprint(
      this.camera,
      this.ray,
      this.plan?.bounds ?? null,
      this.s3d?.size ?? 1000
    )
  }

  private pick(clientX: number, clientY: number): string | null {
    if (!this.s3d) return null
    const r = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((clientX - r.left) / r.width) * 2 - 1,
      -((clientY - r.top) / r.height) * 2 + 1
    )
    this.ray.setFromCamera(ndc, this.camera)
    const hit = this.ray.intersectObject(this.s3d.plotMesh, false)[0]
    return hit?.instanceId !== undefined
      ? (this.s3d.plotIds[hit.instanceId] ?? null)
      : null
  }

  private hover() {
    const at = this.hoverAt!
    this.hoverAt = null
    this.cb.onHover(this.pick(at.x, at.y), at.x, at.y)
  }

  private onDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY, t: performance.now() }
    this.cb.onHover(null, 0, 0)
  }

  private onUp = (e: PointerEvent) => {
    const d = this.down
    this.down = null
    if (!d || e.button !== 0) return
    if (
      Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6 &&
      performance.now() - d.t < 600
    ) {
      this.cb.onTap(this.pick(e.clientX, e.clientY))
    }
  }

  private onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.buttons) return
    this.hoverAt = { x: e.clientX, y: e.clientY }
  }

  private onLeave = () => this.cb.onHover(null, 0, 0)

  dispose() {
    cancelAnimationFrame(this.raf)
    const el = this.renderer.domElement
    el.removeEventListener("pointerdown", this.onDown)
    el.removeEventListener("pointerup", this.onUp)
    el.removeEventListener("pointermove", this.onMove)
    el.removeEventListener("pointerleave", this.onLeave)
    this.controls.dispose()
    this.s3d?.dispose()
    for (const l of this.labels) l.el.remove()
    this.pin.remove()
    this.renderer.dispose()
    el.remove()
  }
}
