import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react"
import type { Rect } from "./site-geometry"

/** Camera: world point at the centre of the box, and world units per pixel. */
export interface View {
  cx: number
  cy: number
  upp: number
}

export interface ViewFrame {
  view: View
  box: Rect
  homeUpp: number
}

const MAX_ZOOM = 16
const MIN_ZOOM = 1 / 1.6

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

function reducedMotion(): boolean {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  )
}

/**
 * Owns the map camera outside React state: the viewBox is written straight to
 * the SVG on every frame, so dragging and zooming never re-render the plots.
 * `onFrame` runs after each change to sync labels, the minimap and detail.
 */
export function useSiteViewport({
  svgRef,
  bounds,
  resetKey,
  onFrame,
  onTap,
}: {
  svgRef: RefObject<SVGSVGElement | null>
  bounds: Rect
  /** Changing this (e.g. the cemetery id) re-frames the whole park. */
  resetKey: string
  onFrame: (frame: ViewFrame) => void
  onTap: (clientX: number, clientY: number) => void
}) {
  const view = useRef<View | null>(null)
  const size = useRef({ w: 1, h: 1 })
  const atHome = useRef(true)
  const frame = useRef<number | null>(null)
  const dragging = useRef(false)
  const cb = useRef({ bounds, onFrame, onTap })

  useEffect(() => {
    cb.current = { bounds, onFrame, onTap }
  })

  // The search bar and legend float over the map; the home view leaves room
  // for them so the park's edge and the entrance stay uncovered.
  const homeView = useCallback((): View => {
    const b = cb.current.bounds
    const s = size.current
    return {
      cx: b.x + b.w / 2,
      cy: b.y + b.h / 2,
      upp: Math.max(b.w / Math.max(1, s.w - 24), b.h / Math.max(1, s.h - 116)),
    }
  }, [])

  const clampView = useCallback(
    (v: View): View => {
      const b = cb.current.bounds
      const home = homeView().upp
      return {
        upp: clamp(v.upp, home / MAX_ZOOM, home / MIN_ZOOM),
        cx: clamp(v.cx, b.x, b.x + b.w),
        cy: clamp(v.cy, b.y, b.y + b.h),
      }
    },
    [homeView]
  )

  const apply = useCallback(
    (v: View) => {
      view.current = v
      const svg = svgRef.current
      if (!svg) return
      const w = size.current.w * v.upp
      const h = size.current.h * v.upp
      const box = { x: v.cx - w / 2, y: v.cy - h / 2, w, h }
      svg.setAttribute("viewBox", `${box.x} ${box.y} ${box.w} ${box.h}`)
      cb.current.onFrame({ view: v, box, homeUpp: homeView().upp })
    },
    [homeView, svgRef]
  )

  const stop = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    frame.current = null
  }, [])

  const setView = useCallback(
    (next: View, animate = false) => {
      const target = clampView(next)
      const from = view.current
      stop()
      if (!animate || !from || reducedMotion()) {
        apply(target)
        return
      }
      const start = performance.now()
      const duration = 460
      const step = (now: number) => {
        const t = ease(Math.min(1, (now - start) / duration))
        apply({
          cx: lerp(from.cx, target.cx, t),
          cy: lerp(from.cy, target.cy, t),
          upp: Math.exp(lerp(Math.log(from.upp), Math.log(target.upp), t)),
        })
        frame.current = t < 1 ? requestAnimationFrame(step) : null
      }
      frame.current = requestAnimationFrame(step)
    },
    [apply, clampView, stop]
  )

  /** Zooms by `factor` (<1 zooms in) keeping the given box point fixed. */
  const zoomAt = useCallback(
    (factor: number, px?: number, py?: number, animate = false) => {
      const v = view.current ?? homeView()
      const { w, h } = size.current
      const x = (px ?? w / 2) - w / 2
      const y = (py ?? h / 2) - h / 2
      const home = homeView().upp
      const upp = clamp(v.upp * factor, home / MAX_ZOOM, home / MIN_ZOOM)
      atHome.current = false
      setView(
        {
          upp,
          cx: v.cx + x * v.upp - x * upp,
          cy: v.cy + y * v.upp - y * upp,
        },
        animate
      )
    },
    [homeView, setView]
  )

  const api = useMemo(
    () => ({
      home(animate = true) {
        atHome.current = true
        setView(homeView(), animate)
      },
      zoomBy(factor: number) {
        zoomAt(factor, undefined, undefined, true)
      },
      panBy(dx: number, dy: number) {
        const v = view.current ?? homeView()
        atHome.current = false
        setView({ ...v, cx: v.cx + dx * v.upp, cy: v.cy + dy * v.upp }, true)
      },
      /** Flies to a world point, zooming in far enough to read plot numbers. */
      flyTo(x: number, y: number, minZoom = 3.4) {
        const v = view.current ?? homeView()
        atHome.current = false
        setView(
          { cx: x, cy: y, upp: Math.min(v.upp, homeView().upp / minZoom) },
          true
        )
      },
      centerOn(x: number, y: number) {
        const v = view.current ?? homeView()
        atHome.current = false
        setView({ ...v, cx: x, cy: y })
      },
      isDragging: () => dragging.current,
    }),
    [homeView, setView, zoomAt]
  )

  // Re-frame when the cemetery or the park's shape changes — not when a plot
  // merely changes status, which also rebuilds the layout object.
  const frameKey = `${resetKey}|${bounds.x}|${bounds.y}|${bounds.w}|${bounds.h}`
  useEffect(() => {
    atHome.current = true
    setView(homeView())
  }, [frameKey, homeView, setView])

  // Track the box size; stay framed on the park until the user moves away.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const observer = new ResizeObserver(() => {
      const r = svg.getBoundingClientRect()
      if (!r.width || !r.height) return
      size.current = { w: r.width, h: r.height }
      setView(atHome.current || !view.current ? homeView() : view.current)
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [homeView, setView, svgRef])

  // Pointer gestures: drag to pan, pinch to zoom, tap to select; wheel zooms.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const pointers = new Map<number, { x: number; y: number }>()
    let drag: { x: number; y: number; v: View; moved: boolean } | null = null
    let pinch: { dist: number; v: View; mid: { x: number; y: number } } | null =
      null
    let gesture = false
    const local = (e: { clientX: number; clientY: number }) => {
      const r = svg.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return
      stop()
      pointers.set(e.pointerId, local(e))
      svg.setPointerCapture?.(e.pointerId)
      const pts = [...pointers.values()]
      if (pts.length === 1) {
        gesture = false
        drag = { ...pts[0], v: view.current ?? homeView(), moved: false }
      } else if (pts.length === 2) {
        const [a, b] = pts
        pinch = {
          dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
          v: view.current ?? homeView(),
          mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        }
        drag = null
        gesture = true
      }
    }
    const move = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return
      pointers.set(e.pointerId, local(e))
      const { w, h } = size.current
      if (pinch && pointers.size >= 2) {
        const [a, b] = [...pointers.values()]
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        const home = homeView().upp
        const upp = clamp(
          (pinch.v.upp * pinch.dist) / (Math.hypot(a.x - b.x, a.y - b.y) || 1),
          home / MAX_ZOOM,
          home / MIN_ZOOM
        )
        const wx = pinch.v.cx + (pinch.mid.x - w / 2) * pinch.v.upp
        const wy = pinch.v.cy + (pinch.mid.y - h / 2) * pinch.v.upp
        atHome.current = false
        setView({
          upp,
          cx: wx - (mid.x - w / 2) * upp,
          cy: wy - (mid.y - h / 2) * upp,
        })
        return
      }
      if (!drag) return
      const p = pointers.get(e.pointerId)!
      const dx = p.x - drag.x
      const dy = p.y - drag.y
      if (!drag.moved && Math.hypot(dx, dy) > 5) {
        drag.moved = true
        gesture = true
        dragging.current = true
        svg.classList.add("is-dragging")
      }
      if (drag.moved) {
        atHome.current = false
        setView({
          ...drag.v,
          cx: drag.v.cx - dx * drag.v.upp,
          cy: drag.v.cy - dy * drag.v.upp,
        })
      }
    }
    const up = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return
      pointers.delete(e.pointerId)
      if (pointers.size === 1) {
        const rest = [...pointers.values()][0]
        drag = { ...rest, v: view.current ?? homeView(), moved: true }
        pinch = null
        return
      }
      if (pointers.size > 0) return
      if (!gesture && e.type === "pointerup")
        cb.current.onTap(e.clientX, e.clientY)
      drag = null
      pinch = null
      dragging.current = false
      svg.classList.remove("is-dragging")
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
      const speed = e.ctrlKey ? 0.01 : 0.0016
      const p = local(e)
      zoomAt(Math.exp(clamp(e.deltaY * unit * speed, -0.6, 0.6)), p.x, p.y)
    }
    svg.addEventListener("pointerdown", down)
    svg.addEventListener("pointermove", move)
    svg.addEventListener("pointerup", up)
    svg.addEventListener("pointercancel", up)
    svg.addEventListener("wheel", wheel, { passive: false })
    return () => {
      svg.removeEventListener("pointerdown", down)
      svg.removeEventListener("pointermove", move)
      svg.removeEventListener("pointerup", up)
      svg.removeEventListener("pointercancel", up)
      svg.removeEventListener("wheel", wheel)
      stop()
    }
  }, [homeView, setView, stop, svgRef, zoomAt])

  return api
}
