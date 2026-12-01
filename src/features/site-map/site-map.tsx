import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
} from "react"
import type { PlotStatus } from "@/types/domain"
import { PW, type SiteLayout } from "./site-geometry"
import { SiteLegend, SiteMinimap, SiteTools } from "./site-map-controls"
import { SiteSearch } from "./site-map-search"
import { mapStatusColor, type MapLayer } from "./site-palette"
import { SiteLabels, SiteMarker, SitePlotsLayer } from "./site-plots-layer"
import { getScenery } from "./site-scenery"
import { useSiteViewport, type ViewFrame } from "./use-site-viewport"
import "./site-map.css"

export interface SiteMapHandle {
  /** Selects nothing; flies the camera to a plot. */
  flyTo: (plotId: string) => void
  /** Frames the whole cemetery. */
  home: () => void
  focusSearch: () => void
}

/** Turns a React id into something safe inside `url(#…)` references. */
export function useMapIdPrefix(): string {
  return `sm${useId().replace(/[^a-zA-Z0-9]/g, "")}-`
}

/**
 * Aerial site plan of one cemetery. Plots come from the database; the park
 * around them (roads, chapel, trees, car parks) is generated from the
 * sections so any layout the office builds gets a believable plan.
 */
export function SiteMap({
  layout,
  seedKey,
  idPrefix,
  selectedId,
  onSelect,
  visibleIds = null,
  statusFilter,
  onStatusToggle,
  compact = false,
  ariaLabel,
  handleRef,
  className = "",
}: {
  layout: SiteLayout
  /** Stable per cemetery so trees and cars never move between visits. */
  seedKey: string
  /** Prefix for SVG ids; pass the same one to `PlotLocator`. */
  idPrefix: string
  selectedId: string | null
  onSelect: (id: string | null) => void
  /** Plots outside this set are dimmed; null shows every plot at full. */
  visibleIds?: Set<string> | null
  statusFilter?: ReadonlySet<PlotStatus>
  onStatusToggle?: (status: PlotStatus) => void
  /** Phone layout: no minimap or full-screen button. */
  compact?: boolean
  ariaLabel: string
  handleRef?: Ref<SiteMapHandle>
  className?: string
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const miniVpRef = useRef<SVGRectElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const lastFrame = useRef<ViewFrame | null>(null)
  const [layer, setLayer] = useState<MapLayer>("status")
  const [fullscreen, setFullscreen] = useState(false)

  /** Keeps labels a constant on-screen size and syncs the overview box. */
  const syncFrame = useCallback((frame: ViewFrame) => {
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
    const vp = miniVpRef.current
    if (vp) {
      vp.setAttribute("x", String(frame.box.x))
      vp.setAttribute("y", String(frame.box.y))
      vp.setAttribute("width", String(frame.box.w))
      vp.setAttribute("height", String(frame.box.h))
    }
  }, [])

  const handleTap = useCallback(
    (clientX: number, clientY: number) => {
      const el = document.elementFromPoint(clientX, clientY)
      if (!el || !svgRef.current?.contains(el)) return
      const id = el.closest<SVGElement>("[data-pid]")?.dataset.pid
      onSelect(id ?? null)
    },
    [onSelect]
  )

  const camera = useSiteViewport({
    svgRef,
    bounds: layout.bounds,
    resetKey: seedKey,
    onFrame: syncFrame,
    onTap: handleTap,
  })

  // Newly mounted labels (selection marker, a new section) need a transform
  // before paint, not on the next camera move.
  useLayoutEffect(() => {
    if (lastFrame.current) syncFrame(lastFrame.current)
  }, [layout, selectedId, syncFrame])

  useImperativeHandle(
    handleRef,
    () => ({
      flyTo(id) {
        const p = layout.byId.get(id)
        if (p) camera.flyTo(p.x + PW / 2, p.y + 7)
      },
      home: () => camera.home(),
      focusSearch() {
        searchRef.current?.focus()
        searchRef.current?.select()
      },
    }),
    [camera, layout]
  )

  useEffect(() => {
    const onChange = () =>
      setFullscreen(document.fullscreenElement === boxRef.current)
    document.addEventListener("fullscreenchange", onChange)
    return () => document.removeEventListener("fullscreenchange", onChange)
  }, [])

  const hideTip = () => {
    if (tipRef.current) tipRef.current.style.display = "none"
  }

  const selected = selectedId ? (layout.byId.get(selectedId) ?? null) : null
  const scenery = getScenery(layout, seedKey, idPrefix)
  const worldId = `${idPrefix}world`

  return (
    <div
      ref={boxRef}
      className={`relative isolate overflow-hidden rounded-2xl border border-deep/15 bg-[#3d6b2b] shadow-[inset_0_0_60px_rgba(0,0,0,.25)] ${fullscreen ? "rounded-none" : ""} ${className}`}
    >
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
          const tip = tipRef.current
          const box = boxRef.current
          if (!tip || !box || e.pointerType !== "mouse" || camera.isDragging())
            return hideTip()
          const id = (e.target as Element).closest<SVGElement>("[data-pid]")
            ?.dataset.pid
          const p = id ? layout.byId.get(id) : undefined
          if (!p) return hideTip()
          const r = box.getBoundingClientRect()
          tip.replaceChildren()
          const dot = document.createElement("span")
          dot.style.cssText = `display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:${mapStatusColor[p.status]}`
          tip.append(
            dot,
            `${p.label} · ${p.status}${p.holder ? ` · ${p.holder}` : ""}`
          )
          tip.style.display = "block"
          tip.style.left = `${Math.min(e.clientX - r.left + 14, r.width - tip.offsetWidth - 8)}px`
          tip.style.top = `${e.clientY - r.top + 16}px`
        }}
        onPointerLeave={hideTip}
        onPointerDown={hideTip}
      >
        <g id={worldId}>
          <g dangerouslySetInnerHTML={{ __html: scenery }} />
          <SitePlotsLayer
            plots={layout.plots}
            layer={layer}
            visibleIds={visibleIds}
          />
        </g>
        <SiteLabels layout={layout} />
        <SiteMarker plot={selected} />
      </svg>

      <SiteSearch
        plots={layout.plots}
        inputRef={searchRef}
        idPrefix={idPrefix}
        onPick={(id) => {
          onSelect(id)
          const p = layout.byId.get(id)
          if (p) camera.flyTo(p.x + PW / 2, p.y + 7)
        }}
      />
      <SiteTools
        onZoom={camera.zoomBy}
        onHome={() => camera.home()}
        layer={layer}
        onLayer={setLayer}
        fullscreen={fullscreen}
        onFullscreen={
          compact || !document.fullscreenEnabled
            ? undefined
            : () => {
                if (document.fullscreenElement) void document.exitFullscreen()
                else void boxRef.current?.requestFullscreen()
              }
        }
      />
      <SiteLegend
        layer={layer}
        plots={layout.plots}
        active={statusFilter}
        onToggle={onStatusToggle}
        wide={!compact}
      />
      {!compact && (
        <SiteMinimap
          bounds={layout.bounds}
          worldId={worldId}
          viewportRef={miniVpRef}
          onCenter={camera.centerOn}
        />
      )}
      <div
        ref={tipRef}
        className="pointer-events-none absolute z-[4] hidden rounded-lg bg-navy px-2.5 py-1.5 text-[13px] whitespace-nowrap text-white shadow-lg"
      />
    </div>
  )
}

/** Small live crop of the map around one plot, for the details panel. */
export function PlotLocator({
  layout,
  idPrefix,
  plotId,
}: {
  layout: SiteLayout
  idPrefix: string
  plotId: string
}) {
  const p = layout.byId.get(plotId)
  if (!p) return null
  const w = 150
  const h = 96
  return (
    <svg
      viewBox={`${p.x + PW / 2 - w / 2} ${p.y + 7 - h / 2} ${w} ${h}`}
      className="block aspect-[150/96] w-full rounded-xl bg-[#3d6b2b]"
      aria-hidden="true"
    >
      <use href={`#${idPrefix}world`} />
      <rect
        className="sm-pulse"
        x={p.x - 3}
        y={p.y - 3}
        width={PW + 6}
        height={20}
        rx={4}
        fill="none"
        stroke="#fff"
        strokeWidth={2}
      />
    </svg>
  )
}
