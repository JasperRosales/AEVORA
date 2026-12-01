import {
  Check,
  Layers,
  LocateFixed,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Rotate3d,
} from "lucide-react"
import {
  useMemo,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react"
import type { PlotCategory, PlotStatus } from "@/types/domain"
import type { PlacedPlot, Rect } from "./site-types"
import type { MapView } from "./site-view"
import {
  MAP_CATEGORIES,
  MAP_LAYERS,
  MAP_STATUSES,
  mapCategoryColor,
  mapStatusColor,
  statusShort,
  type MapLayer,
} from "./site-palette"

/** Shared look for the floating map overlays. */
export const PANEL =
  "bg-white/95 text-navy shadow-[0_4px_16px_rgba(6,22,51,.2)] backdrop-blur"

const TOOL =
  "flex size-11 items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-teal"
/** Idle look; pressed buttons swap in their own colours instead. */
const IDLE = "text-deep hover:bg-cream active:bg-cream/70"

/** 3D / 2D switch, zoom, layer picker, top-down tilt, re-frame, full screen. */
export function SiteTools({
  onZoom,
  onHome,
  layer,
  onLayer,
  view,
  onView,
  canUse3d,
  top,
  onTop,
  fullscreen,
  onFullscreen,
}: {
  onZoom: (factor: number) => void
  onHome: () => void
  layer: MapLayer
  onLayer: (layer: MapLayer) => void
  view: MapView
  onView: (view: MapView) => void
  canUse3d: boolean
  top: boolean
  onTop: (top: boolean) => void
  fullscreen: boolean
  onFullscreen?: () => void
}) {
  const [menu, setMenu] = useState(false)
  return (
    <div className="absolute top-3 right-3 z-[3] flex flex-col items-end gap-2.5">
      {canUse3d && (
        <div
          role="group"
          aria-label="Map view"
          className={`flex flex-col divide-y divide-deep/10 overflow-hidden rounded-xl ${PANEL}`}
        >
          {(["3d", "plan"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              title={v === "3d" ? "3D view" : "Flat plan view"}
              onClick={() => onView(v)}
              className={`${TOOL} text-[13px] font-bold ${view === v ? "bg-deep text-cream" : IDLE}`}
            >
              {v === "3d" ? "3D" : "2D"}
            </button>
          ))}
        </div>
      )}
      <div
        className={`flex flex-col divide-y divide-deep/10 overflow-hidden rounded-xl ${PANEL}`}
      >
        <button
          type="button"
          className={`${TOOL} ${IDLE}`}
          aria-label="Zoom in"
          title="Zoom in (+)"
          onClick={() => onZoom(0.62)}
        >
          <Plus size={20} />
        </button>
        <button
          type="button"
          className={`${TOOL} ${IDLE}`}
          aria-label="Zoom out"
          title="Zoom out (−)"
          onClick={() => onZoom(1.6)}
        >
          <Minus size={20} />
        </button>
      </div>
      <div
        className={`relative flex flex-col divide-y divide-deep/10 rounded-xl ${PANEL}`}
      >
        <button
          type="button"
          className={`${TOOL} ${IDLE} rounded-t-xl ${menu ? "bg-cream" : ""}`}
          aria-label="Map layers"
          aria-expanded={menu}
          title="Map layers"
          onClick={() => setMenu((m) => !m)}
        >
          <Layers size={19} />
        </button>
        {view === "3d" && (
          <button
            type="button"
            className={`${TOOL} ${top ? "bg-cream text-teal" : IDLE}`}
            aria-label="Top-down view"
            aria-pressed={top}
            title={top ? "Tilt back to 3D" : "Look straight down"}
            onClick={() => onTop(!top)}
          >
            <Rotate3d size={19} />
          </button>
        )}
        <button
          type="button"
          className={`${TOOL} ${IDLE} ${onFullscreen ? "" : "rounded-b-xl"}`}
          aria-label="Show whole cemetery"
          title="Show whole cemetery (0)"
          onClick={onHome}
        >
          <LocateFixed size={19} />
        </button>
        {onFullscreen && (
          <button
            type="button"
            className={`${TOOL} ${IDLE} rounded-b-xl`}
            aria-label={fullscreen ? "Exit full screen" : "Full screen"}
            title={fullscreen ? "Exit full screen" : "Full screen"}
            onClick={onFullscreen}
          >
            {fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
        )}
        {menu && (
          <div
            role="menu"
            className={`absolute top-0 right-[52px] w-56 rounded-xl p-1.5 ${PANEL}`}
          >
            {MAP_LAYERS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="menuitemradio"
                aria-checked={layer === l.id}
                onClick={() => {
                  onLayer(l.id)
                  setMenu(false)
                }}
                className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-cream"
              >
                <Check
                  size={15}
                  className={`mt-0.5 shrink-0 ${layer === l.id ? "text-teal" : "invisible"}`}
                />
                <span>
                  <span className="block text-sm font-semibold">{l.label}</span>
                  <span className="block text-xs text-deep/60">{l.hint}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** Colour key with live counts; status chips can toggle the status filter. */
export function SiteLegend({
  layer,
  plots,
  active,
  onToggle,
  wide,
}: {
  layer: MapLayer
  plots: PlacedPlot[]
  active?: ReadonlySet<PlotStatus>
  onToggle?: (status: PlotStatus) => void
  wide: boolean
}) {
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of plots) {
      const k = layer === "type" ? p.category : p.status
      m.set(k, (m.get(k) ?? 0) + 1)
    }
    return m
  }, [layer, plots])
  const items: {
    key: string
    label: string
    color: string
    status?: PlotStatus
  }[] =
    layer === "type"
      ? MAP_CATEGORIES.map((c: PlotCategory) => ({
          key: c,
          label: c,
          color: mapCategoryColor[c],
        }))
      : MAP_STATUSES.map((s) => ({
          key: s,
          label: statusShort[s],
          color: mapStatusColor[s],
          status: s,
        }))
  return (
    <div
      className={`absolute bottom-3 left-3 z-[2] flex flex-wrap rounded-xl ${PANEL} ${wide ? "max-w-[calc(100%-240px)] gap-1 px-2 py-1.5 text-[13px] max-md:max-w-[calc(100%-24px)]" : "max-w-[calc(100%-24px)] gap-x-0.5 px-1 py-1 text-[11px] [&>*]:px-1.5 [&>*]:py-0.5"}`}
    >
      {items.map((it) => {
        const toggle = it.status && onToggle && layer !== "type"
        const on = !active?.size || (it.status ? active.has(it.status) : true)
        const body = (
          <>
            <span
              className="inline-block size-2.5 shrink-0 rounded-full"
              style={{ background: it.color }}
            />
            {it.label}
            <span className="text-deep/50 tabular-nums">
              {counts.get(it.key) ?? 0}
            </span>
          </>
        )
        return toggle ? (
          <button
            key={it.key}
            type="button"
            aria-pressed={!!active?.has(it.status!)}
            title={`Show only ${it.status} plots`}
            onClick={() => onToggle(it.status!)}
            className={`flex items-center gap-1.5 rounded-lg px-2 py-1 whitespace-nowrap transition hover:bg-cream ${on ? "" : "opacity-45"} ${active?.has(it.status!) ? "bg-cream font-semibold" : ""}`}
          >
            {body}
          </button>
        ) : (
          <span
            key={it.key}
            className="flex items-center gap-1.5 px-2 py-1 whitespace-nowrap"
          >
            {body}
          </span>
        )
      })}
    </div>
  )
}

/** Overview inset: the whole park with the current view; click to jump. */
export function SiteMinimap({
  bounds,
  worldId,
  footprintRef,
  onCenter,
}: {
  bounds: Rect
  worldId: string
  footprintRef: RefObject<SVGPolygonElement | null>
  onCenter: (x: number, y: number) => void
}) {
  const toWorld = (e: ReactPointerEvent<SVGSVGElement>) => {
    const svg = e.currentTarget
    const m = svg.getScreenCTM()
    if (!m) return
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    onCenter(pt.x, pt.y)
  }
  const width = Math.min(200, (150 * bounds.w) / bounds.h)
  return (
    <div
      className={`absolute right-3 bottom-3 z-[2] rounded-xl p-2 max-md:hidden ${PANEL}`}
      style={{ width: width + 16 }}
    >
      <p className="mb-1 px-0.5 text-xs font-semibold">Overview</p>
      <svg
        viewBox={`${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`}
        className="block cursor-pointer touch-none rounded-lg"
        style={{ width, height: (width * bounds.h) / bounds.w }}
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          toWorld(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) toWorld(e)
        }}
      >
        <use href={`#${worldId}`} />
        <polygon
          ref={footprintRef}
          fill="rgba(79,120,148,.22)"
          stroke="#fff"
          strokeWidth={bounds.w / 90}
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}
