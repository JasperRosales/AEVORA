import * as THREE from "three"
import { MapControls } from "three/examples/jsm/controls/MapControls.js"
import { buildScene3D, type Scene3D } from "./scene3d-build"
import { groundFootprint } from "./scene3d-overlay"
import type { MapLayer } from "./site-palette"
import { sceneQuality } from "./site-quality"
import { PH, PW } from "./site-sections"
import type { PlacedPlot, Pt, SitePlan } from "./site-types"

const FOV = 38
const TILT = 0.95
/** Steepest home tilt, used on tall portrait screens. */
const TILT_PORTRAIT = 0.6
const TOP = 0.001
const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
/**
 * Screen room (NDC) the home view fits the park into: the search bar sits
 * above it and the legend below, so the park is never framed under them.
 */
const ROOM = { x: 0.94, top: 0.78, bottom: -0.8 }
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
    /** Lower wins a collision: the name, then sections, then landmarks. */
    prio: number
    /** Size in px, measured the first time it shows. */
    w: number
    h: number
  }[] = []
  private pin: HTMLDivElement
  private pinPos: THREE.Vector3 | null = null
  private down: { x: number; y: number; t: number } | null = null
  private hoverAt: { x: number; y: number } | null = null
  private lastFoot = 0
  /** The user moved the camera since the park was framed. */
  private touched = false
  private painted: Parameters<SiteScene["paint"]> | null = null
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
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, sceneQuality.maxPixelRatio)
    )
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
    this.controls.addEventListener("start", () => {
      this.anim = null
      this.touched = true
    })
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
    el.addEventListener("webglcontextlost", this.onContextLost)
    el.addEventListener("webglcontextrestored", this.onContextRestored)
    this.loop()
  }

  /** Phones drop the GPU context in the background or under memory
   *  pressure: wait for it instead of leaving a dead canvas. */
  private onContextLost = (e: Event) => {
    e.preventDefault()
    cancelAnimationFrame(this.raf)
  }

  /** Rebuild everything on the new context, keeping the camera where it was. */
  private onContextRestored = () => {
    const plan = this.plan
    const pose = this.pose()
    this.s3d = null
    this.plan = null
    if (plan) {
      this.setPlan(plan)
      this.apply(pose)
      if (this.painted) this.paint(...this.painted)
    }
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
      this.camera.far = this.s3d.size * 14
      this.camera.updateProjectionMatrix()
      this.buildLabels(plan)
    }
    this.plan = plan
    if (reframe) {
      this.touched = false
      this.home(false)
    }
    this.dirty = true
  }

  paint(plots: PlacedPlot[], layer: MapLayer, visible: Set<string> | null) {
    this.painted = [plots, layer, visible]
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

  /**
   * Home tilt: the usual oblique view on landscape screens, steeper on
   * portrait ones, where a shallow view spends half the screen on sky.
   */
  private tilt(): number {
    if (this.top) return TOP
    const t = THREE.MathUtils.clamp((this.camera.aspect - 0.5) / 0.5, 0, 1)
    return THREE.MathUtils.lerp(TILT_PORTRAIT, TILT, t)
  }

  /**
   * The closest pose at this tilt that shows the whole park inside the
   * screen room: projects the park's corners for the real aspect ratio
   * (so a phone frames it as well as a monitor) and centres them.
   */
  private framing(phi: number, theta: number): Pose {
    const B = this.plan!.bounds
    const corners: THREE.Vector3[] = []
    for (const x of [B.x, B.x + B.w])
      for (const z of [B.y, B.y + B.h])
        for (const h of [0, 16]) corners.push(new THREE.Vector3(x, h, z))
    const cam = this.camera.clone()
    const target = new THREE.Vector3(B.x + B.w / 2, 0, B.y + B.h / 2)
    const v = new THREE.Vector3()
    const place = (r: number) => {
      cam.position.copy(target).add(v.setFromSphericalCoords(r, phi, theta))
      cam.lookAt(target)
      cam.updateMatrixWorld()
    }
    const extent = () => {
      const e = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }
      for (const c of corners) {
        v.copy(c).project(cam)
        if (v.z > 1) return null
        e.x0 = Math.min(e.x0, v.x)
        e.x1 = Math.max(e.x1, v.x)
        e.y0 = Math.min(e.y0, v.y)
        e.y1 = Math.max(e.y1, v.y)
      }
      return e
    }
    const fits = (r: number) => {
      place(r)
      const e = extent()
      return (
        !!e &&
        e.x0 >= -ROOM.x &&
        e.x1 <= ROOM.x &&
        e.y0 >= ROOM.bottom &&
        e.y1 <= ROOM.top
      )
    }
    let radius = Math.max(B.w, B.h)
    for (let pass = 0; pass < 3; pass++) {
      let lo = 10
      let hi = Math.max(B.w, B.h) * 20
      for (let i = 0; i < 28; i++) {
        const mid = (lo + hi) / 2
        if (fits(mid)) hi = mid
        else lo = mid
      }
      radius = hi
      // Re-centre: move the target to the ground point under the box's
      // offset from the middle of the screen room, then fit again.
      place(radius)
      const e = extent()
      if (!e) break
      const off = new THREE.Vector2(
        (e.x0 + e.x1) / 2,
        (e.y0 + e.y1) / 2 - (ROOM.top + ROOM.bottom) / 2
      )
      if (Math.abs(off.x) + Math.abs(off.y) < 0.01) break
      this.ray.setFromCamera(off, cam)
      const hit = new THREE.Vector3()
      if (this.ray.ray.intersectPlane(GROUND, hit)) target.set(hit.x, 0, hit.z)
    }
    return { target, radius, phi, theta }
  }

  /**
   * Home heading: looking north from the gate, except on a portrait screen
   * with a wide park, which turns a quarter so the park's long side runs
   * up the screen (sections read top to bottom, the gate on the left) and
   * fills it instead of a thin strip across the middle.
   */
  private heading(): number {
    const B = this.plan!.bounds
    return this.camera.aspect < 0.85 && B.w > B.h * 1.05 ? Math.PI / 2 : 0
  }

  /** Frames the whole park, tilted (or straight down in top view). */
  home(animate = true) {
    if (!this.plan || !this.s3d) return
    const pose = this.framing(this.tilt(), this.heading())
    // A narrow portrait screen needs the camera further back than a wide
    // one; let the zoom-out limit follow, or the controls would clamp it.
    this.controls.maxDistance = Math.max(this.s3d.size * 2, pose.radius * 1.3)
    this.go(pose, animate)
  }

  setTop(top: boolean) {
    this.top = top
    this.touched = true
    const p = this.pose()
    this.go(
      { ...p, phi: this.tilt(), theta: top ? this.heading() : p.theta },
      true
    )
  }

  flyTo(x: number, y: number) {
    this.touched = true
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
    this.touched = true
    this.go({ ...this.pose(), target: new THREE.Vector3(x, 0, y) }, false)
  }

  zoomBy(factor: number) {
    this.touched = true
    const p = this.pose()
    const r = THREE.MathUtils.clamp(
      p.radius * factor,
      this.controls.minDistance,
      this.controls.maxDistance
    )
    this.go({ ...p, radius: r }, true)
  }

  panBy(dx: number, dy: number) {
    this.touched = true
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
    // Until the user moves, keep the park framed for the real screen shape
    // (the first frame may have been laid out before the canvas had a size).
    if (!this.touched && this.plan) this.home(false)
    this.dirty = true
  }

  private buildLabels(plan: SitePlan) {
    for (const l of this.labels) l.el.remove()
    this.labels = plan.labels
      .map((l) => {
        const el = document.createElement("div")
        el.className = "sm3-label"
        el.textContent = l.text
        el.style.background = l.tone
        this.labelLayer.append(el)
        const at = l.at ?? { x: l.x, y: l.y, h: 6 }
        return {
          el,
          pos: new THREE.Vector3(at.x, at.h, at.y),
          sign: l.sign,
          prio: l.sign ? 0 : l.fitWidth ? 1 : 2,
          w: 0,
          h: 0,
        }
      })
      .sort((a, b) => a.prio - b.prio)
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

  /**
   * Places the labels in priority order, kept inside the screen; a label
   * that would cover one already placed waits until there is room.
   */
  private placeLabels(w: number, h: number) {
    const taken: { x0: number; y0: number; x1: number; y1: number }[] = []
    const v = new THREE.Vector3()
    for (const l of this.labels) {
      const hide = () => (l.el.style.display = "none")
      if (l.sign && this.onScreenWidth(l.pos, l.sign, w) > SIGN_READABLE_PX) {
        hide()
        continue
      }
      v.copy(l.pos).project(this.camera)
      if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) {
        hide()
        continue
      }
      l.el.style.display = ""
      if (!l.w) {
        l.w = l.el.offsetWidth
        l.h = l.el.offsetHeight
      }
      const x0 = THREE.MathUtils.clamp(
        ((v.x + 1) / 2) * w - l.w / 2,
        6,
        Math.max(6, w - l.w - 6)
      )
      const y0 = ((1 - v.y) / 2) * h - l.h
      const box = { x0, y0, x1: x0 + l.w, y1: y0 + l.h }
      if (
        taken.some(
          (t) =>
            box.x0 < t.x1 + 4 &&
            box.x1 > t.x0 - 4 &&
            box.y0 < t.y1 + 2 &&
            box.y1 > t.y0 - 2
        )
      ) {
        hide()
        continue
      }
      taken.push(box)
      l.el.style.transform = `translate(${x0}px, ${y0}px)`
    }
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
    this.placeLabels(w, h)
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
    el.removeEventListener("webglcontextlost", this.onContextLost)
    el.removeEventListener("webglcontextrestored", this.onContextRestored)
    this.controls.dispose()
    this.s3d?.dispose()
    for (const l of this.labels) l.el.remove()
    this.pin.remove()
    this.renderer.dispose()
    el.remove()
  }
}
