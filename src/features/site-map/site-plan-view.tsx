import {
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react"
import { SiteLabels, SiteMarker, SitePlotsLayer } from "./site-plots-layer"
import { getScenery } from "./site-scenery"
import { PW } from "./site-sections"
import type { MapViewProps } from "./site-view"
import { useSiteViewport, type ViewFrame } from "./use-site-viewport"

/**
 * The flat "Plan" view: an aerial SVG drawing with pan/zoom. Also the
 * fallback when WebGL isn't available.
 */
export function SitePlanView({
  plan,
  idPrefix,
  layer,
  visibleIds,
  selected,
  onSelect,
  onHover,
  onFootprint,
  handleRef,
  ariaLabel,
}: MapViewProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const lastFrame = useRef<ViewFrame | null>(null)

  /** Keeps labels a constant on-screen size and reports the view area. */
  const syncFrame = useCallback(
    (frame: ViewFrame) => {
      lastFrame.current = frame
      const svg = svgRef.current
      if (!svg) return
      const k = Math.min(frame.view.upp, frame.homeUpp)
      svg.querySelectorAll<SVGGElement>(".sm-label").forEach((el) => {
        const s = el.dataset.kmax ? Math.min(k, Number(el.dataset.kmax)) : k
        el.setAttribute(
          "transform",
          `translate(${el.dataset.lx} ${el.dataset.ly}) scale(${s})`
        )
      })
      svg.classList.toggle("lod-num", PW / frame.view.upp >= 21)
      const { x, y, w, h } = frame.box
      onFootprint([
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ])
    },
    [onFootprint]
  )

  const handleTap = useCallback(
    (clientX: number, clientY: number) => {
      const el = document.elementFromPoint(clientX, clientY)
      if (!el || !svgRef.current?.contains(el)) return
      onSelect(el.closest<SVGElement>("[data-pid]")?.dataset.pid ?? null)
    },
    [onSelect]
  )

  const camera = useSiteViewport({
    svgRef,
    bounds: plan.bounds,
    resetKey: `${plan.seedKey}|${plan.style}`,
    onFrame: syncFrame,
    onTap: handleTap,
  })

  // Newly mounted labels (selection marker, a new section) need a transform
  // before paint, not on the next camera move.
  useLayoutEffect(() => {
    if (lastFrame.current) syncFrame(lastFrame.current)
  }, [plan, selected, syncFrame])

  useImperativeHandle(
    handleRef,
    () => ({
      flyTo: (x, y) => camera.flyTo(x, y),
      home: () => camera.home(),
      zoomBy: (f) => camera.zoomBy(f),
      centerOn: (x, y) => camera.centerOn(x, y),
    }),
    [camera]
  )

  return (
    <svg
      ref={svgRef}
      className="sm-svg absolute inset-0 h-full w-full"
      role="application"
      aria-label={`${ariaLabel}. Arrow keys pan, plus and minus zoom, 0 shows the whole cemetery.`}
      aria-roledescription="map"
      tabIndex={0}
      onKeyDown={(e) => {
        const pan: Record<string, [number, number]> = {
          ArrowLeft: [-120, 0],
          ArrowRight: [120, 0],
          ArrowUp: [0, -120],
          ArrowDown: [0, 120],
        }
        if (pan[e.key]) camera.panBy(...pan[e.key])
        else if (e.key === "+" || e.key === "=") camera.zoomBy(0.62)
        else if (e.key === "-" || e.key === "_") camera.zoomBy(1.6)
        else if (e.key === "0" || e.key === "Home") camera.home()
        else if (e.key === "Escape") onSelect(null)
        else return
        e.preventDefault()
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || camera.isDragging())
          return onHover(null, 0, 0)
        const id = (e.target as Element).closest<SVGElement>("[data-pid]")
          ?.dataset.pid
        onHover((id && plan.byId.get(id)) || null, e.clientX, e.clientY)
      }}
      onPointerLeave={() => onHover(null, 0, 0)}
      onPointerDown={() => onHover(null, 0, 0)}
    >
      <g id={`${idPrefix}world`}>
        <g dangerouslySetInnerHTML={{ __html: getScenery(plan, idPrefix) }} />
        <SitePlotsLayer
          plots={plan.plots}
          layer={layer}
          visibleIds={visibleIds}
        />
      </g>
      <SiteLabels labels={plan.labels} />
      <SiteMarker plot={selected} />
    </svg>
  )
}
