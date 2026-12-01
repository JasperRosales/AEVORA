import { useEffect, useImperativeHandle, useRef } from "react"
import { SiteScene } from "./scene3d-controller"
import type { MapViewHandle, MapViewProps } from "./site-view"

/**
 * The 3D view. React only mounts the canvas and forwards changes; the
 * `SiteScene` controller owns rendering, camera and picking.
 */
export default function SiteSceneView({
  plan,
  layer,
  visibleIds,
  selected,
  onSelect,
  onHover,
  onFootprint,
  handleRef,
  ariaLabel,
  top,
  onUnavailable,
}: MapViewProps & {
  /** Straight-down camera instead of the tilted one. */
  top: boolean
  /** WebGL failed to start; the shell falls back to the flat plan. */
  onUnavailable: () => void
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<SiteScene | null>(null)
  const cb = useRef({ onSelect, onHover, onFootprint, onUnavailable, plan })

  useEffect(() => {
    cb.current = { onSelect, onHover, onFootprint, onUnavailable, plan }
  })

  // One renderer per mount; tears down WebGL completely on unmount.
  useEffect(() => {
    const host = hostRef.current
    const labels = labelsRef.current
    if (!host || !labels) return
    let scene: SiteScene
    try {
      scene = new SiteScene(host, labels, {
        onTap: (id) => cb.current.onSelect(id),
        onHover: (id, x, y) =>
          cb.current.onHover(
            (id && cb.current.plan.byId.get(id)) || null,
            x,
            y
          ),
        onFootprint: (pts) => cb.current.onFootprint(pts),
      })
    } catch {
      cb.current.onUnavailable()
      return
    }
    sceneRef.current = scene
    const observer = new ResizeObserver(() => scene.resize())
    observer.observe(host)
    scene.resize()
    return () => {
      observer.disconnect()
      scene.dispose()
      sceneRef.current = null
    }
  }, [])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    scene.setPlan(plan)
    scene.paint(plan.plots, layer, visibleIds)
  }, [plan, layer, visibleIds])

  useEffect(() => {
    sceneRef.current?.select(selected)
  }, [selected, plan])

  useEffect(() => {
    const scene = sceneRef.current
    if (scene && scene.top !== top) scene.setTop(top)
  }, [top])

  useImperativeHandle(
    handleRef,
    (): MapViewHandle => ({
      flyTo: (x, y) => sceneRef.current?.flyTo(x, y),
      home: () => sceneRef.current?.home(),
      zoomBy: (f) => sceneRef.current?.zoomBy(f),
      centerOn: (x, y) => sceneRef.current?.centerOn(x, y),
    }),
    []
  )

  return (
    <div
      ref={hostRef}
      className="absolute inset-0 focus-visible:outline-3 focus-visible:outline-teal"
      role="application"
      aria-roledescription="3D map"
      aria-label={`${ariaLabel}. Drag to move, right-drag or two fingers to rotate, scroll or pinch to zoom. Arrow keys pan, plus and minus zoom, 0 shows the whole cemetery.`}
      tabIndex={0}
      onKeyDown={(e) => {
        const scene = sceneRef.current
        if (!scene) return
        const pan: Record<string, [number, number]> = {
          ArrowLeft: [-140, 0],
          ArrowRight: [140, 0],
          ArrowUp: [0, -140],
          ArrowDown: [0, 140],
        }
        if (pan[e.key]) scene.panBy(...pan[e.key])
        else if (e.key === "+" || e.key === "=") scene.zoomBy(0.62)
        else if (e.key === "-" || e.key === "_") scene.zoomBy(1.6)
        else if (e.key === "0" || e.key === "Home") scene.home()
        else if (e.key === "Escape") onSelect(null)
        else return
        e.preventDefault()
      }}
    >
      <div
        ref={labelsRef}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      />
    </div>
  )
}
