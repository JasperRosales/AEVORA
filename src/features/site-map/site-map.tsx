import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react"
import type { PlotStatus } from "@/types/domain"
import { SiteLegend, SiteMinimap, SiteTools } from "./site-map-controls"
import { SiteSearch } from "./site-map-search"
import { mapStatusColor, type MapLayer } from "./site-palette"
import { SitePlanView } from "./site-plan-view"
import { SitePlotsLayer } from "./site-plots-layer"
import { getScenery } from "./site-scenery"
import { PH, PW } from "./site-sections"
import type { PlacedPlot, Pt, SitePlan } from "./site-types"
import type { MapView, MapViewHandle } from "./site-view"
import { webglAvailable } from "./site-webgl"
import "./site-map.css"

// three.js is large: the 3D view loads in its own chunk, on first use.
const SiteSceneView = lazy(() => import("./site-scene-view"))

export interface SiteMapHandle {
  /** Flies the camera to a plot (selection is the caller's job). */
  flyTo: (plotId: string) => void
  /** Frames the whole cemetery. */
  home: () => void
  focusSearch: () => void
}

/** Turns a React id into something safe inside `url(#…)` references. */
export function useMapIdPrefix(): string {
  return `sm${useId().replace(/[^a-zA-Z0-9]/g, "")}-`
}

const VIEW_KEY = "aevora.map.view"

function initialView(): MapView {
  if (!webglAvailable()) return "plan"
  try {
    return localStorage.getItem(VIEW_KEY) === "plan" ? "plan" : "3d"
  } catch {
    return "3d"
  }
}

/**
 * A cemetery map: a realistic 3D park (or the flat plan) generated from the
 * plots in the database, with search, layers, legend and overview on top.
 */
export function SiteMap({
  plan,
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
  plan: SitePlan
  /** Prefix for SVG ids; pass the same one to `PlotLocator`. */
  idPrefix: string
  selectedId: string | null
  onSelect: (id: string | null) => void
  /** Plots outside this set are dimmed; null shows every plot at full. */
  visibleIds?: Set<string> | null
  statusFilter?: ReadonlySet<PlotStatus>
  onStatusToggle?: (status: PlotStatus) => void
  /** Phone layout: no overview inset or full-screen button. */
  compact?: boolean
  ariaLabel: string
  handleRef?: Ref<SiteMapHandle>
  className?: string
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const footRef = useRef<SVGPolygonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const viewRef = useRef<MapViewHandle>(null)
  const [layer, setLayer] = useState<MapLayer>("status")
  const [view, setView] = useState<MapView>(initialView)
  const [top, setTop] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const selected = selectedId ? (plan.byId.get(selectedId) ?? null) : null
  const worldId = `${idPrefix}world`

  const flyToPlot = useCallback(
    (p: PlacedPlot) => viewRef.current?.flyTo(p.x + PW / 2, p.y + PH / 2),
    []
  )

  useImperativeHandle(
    handleRef,
    () => ({
      flyTo(id) {
        const p = plan.byId.get(id)
        if (p) flyToPlot(p)
      },
      home: () => viewRef.current?.home(),
      focusSearch() {
        searchRef.current?.focus()
        searchRef.current?.select()
      },
    }),
    [plan, flyToPlot]
  )

  useEffect(() => {
    const onChange = () =>
      setFullscreen(document.fullscreenElement === boxRef.current)
    document.addEventListener("fullscreenchange", onChange)
    return () => document.removeEventListener("fullscreenchange", onChange)
  }, [])

  const switchView = (next: MapView) => {
    setView(next)
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
  }

  const onHover = useCallback(
    (p: PlacedPlot | null, clientX: number, clientY: number) => {
      const tip = tipRef.current
      const box = boxRef.current
      if (!tip || !box) return
      if (!p) {
        tip.style.display = "none"
        return
      }
      const r = box.getBoundingClientRect()
      const dot = document.createElement("span")
      dot.style.cssText = `display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;background:${mapStatusColor[p.status]}`
      tip.replaceChildren(
        dot,
        `${p.label} · ${p.status}${p.holder ? ` · ${p.holder}` : ""}`
      )
      tip.style.display = "block"
      tip.style.left = `${Math.min(clientX - r.left + 14, r.width - tip.offsetWidth - 8)}px`
      tip.style.top = `${clientY - r.top + 16}px`
    },
    []
  )

  const onFootprint = useCallback((pts: Pt[]) => {
    footRef.current?.setAttribute(
      "points",
      pts.map((p) => `${p.x},${p.y}`).join(" ")
    )
  }, [])

  const viewProps = {
    plan,
    idPrefix,
    layer,
    visibleIds,
    selected,
    onSelect,
    onHover,
    onFootprint,
    handleRef: viewRef,
    ariaLabel,
  }

  return (
    <div
      ref={boxRef}
      className={`relative isolate overflow-hidden rounded-2xl border border-deep/15 bg-[#9cb8c9] shadow-[inset_0_0_60px_rgba(0,0,0,.25)] ${fullscreen ? "rounded-none" : ""} ${className}`}
    >
      {view === "3d" ? (
        <Suspense
          fallback={
            <p className="absolute inset-0 grid place-items-center text-sm font-medium text-white/90">
              Loading 3D map…
            </p>
          }
        >
          <SiteSceneView
            {...viewProps}
            top={top}
            onUnavailable={() => setView("plan")}
          />
        </Suspense>
      ) : (
        <SitePlanView {...viewProps} />
      )}
      {view === "3d" && !compact && (
        // The overview inset and the details crop reuse the flat drawing;
        // the compact (phone) map has neither, so it skips the copy.
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute h-0 w-0 overflow-hidden"
        >
          <g id={worldId}>
            <g
              dangerouslySetInnerHTML={{ __html: getScenery(plan, idPrefix) }}
            />
            <SitePlotsLayer
              plots={plan.plots}
              layer={layer}
              visibleIds={visibleIds}
            />
          </g>
        </svg>
      )}

      <SiteSearch
        plots={plan.plots}
        inputRef={searchRef}
        idPrefix={idPrefix}
        onPick={(id) => {
          onSelect(id)
          const p = plan.byId.get(id)
          if (p) flyToPlot(p)
        }}
      />
      <SiteTools
        onZoom={(f) => viewRef.current?.zoomBy(f)}
        onHome={() => viewRef.current?.home()}
        layer={layer}
        onLayer={setLayer}
        view={view}
        onView={switchView}
        canUse3d={webglAvailable()}
        top={top}
        onTop={setTop}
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
        plots={plan.plots}
        active={statusFilter}
        onToggle={onStatusToggle}
        wide={!compact}
      />
      {!compact && (
        <SiteMinimap
          bounds={plan.bounds}
          worldId={worldId}
          footprintRef={footRef}
          onCenter={(x, y) => viewRef.current?.centerOn(x, y)}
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
  plan,
  idPrefix,
  plotId,
}: {
  plan: SitePlan
  idPrefix: string
  plotId: string
}) {
  const p = plan.byId.get(plotId)
  if (!p) return null
  const w = 150
  const h = 96
  const x = p.x + PW / 2 - w / 2
  const y = p.y + PH / 2 - h / 2
  const clipId = `${idPrefix}locator-clip`
  // Clipped to its own frame so the referenced park (which extends far past
  // this crop) never becomes a huge paint layer.
  return (
    <svg
      viewBox={`${x} ${y} ${w} ${h}`}
      className="block aspect-[150/96] w-full rounded-xl bg-[#3d6b2b]"
      aria-hidden="true"
    >
      <clipPath id={clipId}>
        <rect x={x} y={y} width={w} height={h} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <use href={`#${idPrefix}world`} />
      </g>
      <rect
        x={p.x - 3}
        y={p.y - 3}
        width={PW + 6}
        height={PH + 6}
        rx={4}
        fill="rgba(255,255,255,.18)"
        stroke="#fff"
        strokeWidth={2}
      />
    </svg>
  )
}
