import { memo } from "react"
import {
  hashString,
  PH,
  PW,
  type PlacedPlot,
  type SiteLayout,
} from "./site-geometry"
import { mapCategoryColor, mapStatusColor, type MapLayer } from "./site-palette"

const FLOWERS = ["#ff6f91", "#ffd25e", "#ffffff"]

/** "A-101" → "101": the section is already printed on the parcel label. */
export function shortNumber(label: string): string {
  const dash = label.lastIndexOf("-")
  return dash === -1 ? label : label.slice(dash + 1)
}

/**
 * Every plot cell, coloured by the active layer. Occupied plots get a
 * headstone (and sometimes flowers) so the aerial view still reads as a
 * cemetery. Re-renders only when plots, filters, layer or selection change —
 * never while panning.
 */
export const SitePlotsLayer = memo(function SitePlotsLayer({
  plots,
  layer,
  visibleIds,
}: {
  plots: PlacedPlot[]
  layer: MapLayer
  visibleIds: Set<string> | null
}) {
  const fillOpacity = layer === "aerial" ? 0.06 : layer === "type" ? 0.82 : 0.74
  return (
    <g className="sm-plots">
      {plots.map((p) => {
        const fill =
          layer === "type"
            ? mapCategoryColor[p.category]
            : mapStatusColor[p.status]
        const dim = visibleIds !== null && !visibleIds.has(p.id)
        const h = hashString(p.id)
        return (
          <g key={p.id} opacity={dim ? 0.16 : 1}>
            <rect
              className="sm-plot"
              data-pid={p.id}
              x={p.x}
              y={p.y}
              width={PW}
              height={PH}
              rx={1.2}
              fill={fill}
              fillOpacity={fillOpacity}
              stroke="rgba(255,255,255,.65)"
              strokeWidth={0.7}
            />
            {p.status === "Occupied" && (
              <g className="sm-deco">
                <rect
                  x={p.x + 3}
                  y={p.y + 2.8}
                  width={7}
                  height={3.2}
                  rx={0.8}
                  fill="rgba(0,0,0,.4)"
                />
                <rect
                  x={p.x + 2.4}
                  y={p.y + 2}
                  width={7}
                  height={3.2}
                  rx={0.8}
                  fill="#eeece6"
                />
                {h % 3 === 0 && (
                  <circle
                    cx={p.x + 3 + ((h >> 3) % 6)}
                    cy={p.y + 8.2}
                    r={1.1}
                    fill={FLOWERS[(h >> 5) % 3]}
                  />
                )}
              </g>
            )}
            <text
              className="sm-num"
              x={p.x + PW / 2}
              y={p.y + PH - 2.6}
              textAnchor="middle"
            >
              {shortNumber(p.label)}
            </text>
          </g>
        )
      })}
    </g>
  )
})

/**
 * A screen-size label pinned to a world point (scaled in `onFrame`). With
 * `fitWidth`, it shrinks when zoomed out so it never overhangs its parcel.
 */
function Tag({
  x,
  y,
  text,
  tone = "#102b52",
  fitWidth,
}: {
  x: number
  y: number
  text: string
  tone?: string
  fitWidth?: number
}) {
  const w = text.length * 7.4 + 22
  return (
    <g
      className="sm-label"
      data-lx={x}
      data-ly={y}
      data-kmax={fitWidth ? fitWidth / w : undefined}
    >
      <rect
        x={-w / 2}
        y={-12}
        width={w}
        height={24}
        rx={7}
        fill={tone}
        opacity={0.9}
      />
      <text
        y={4.5}
        textAnchor="middle"
        fill="#fff"
        fontSize={12.5}
        fontWeight={600}
      >
        {text}
      </text>
    </g>
  )
}

/** Section, chapel and entrance labels. */
export const SiteLabels = memo(function SiteLabels({
  layout,
}: {
  layout: SiteLayout
}) {
  const P = layout.plaza
  return (
    <g pointerEvents="none">
      {layout.sections.map((s) => (
        <Tag
          key={s.name}
          x={s.labelX}
          y={s.labelY}
          text={`Section ${s.name}`}
          fitWidth={s.bed.w + 14}
        />
      ))}
      <Tag x={P.x} y={P.y - P.r - 20} text="Chapel" tone="#7c2e1f" />
      <Tag
        x={layout.gate.x}
        y={layout.gate.y + 20}
        text="Main Entrance"
        tone="#061633"
      />
    </g>
  )
})

/** Highlight and pin over the selected plot. */
export function SiteMarker({ plot }: { plot: PlacedPlot | null }) {
  if (!plot) return null
  const w = plot.label.length * 8.4 + 26
  return (
    <g pointerEvents="none">
      <rect
        className="sm-pulse"
        x={plot.x - 3}
        y={plot.y - 3}
        width={PW + 6}
        height={PH + 6}
        rx={4}
        fill="#4f7894"
        fillOpacity={0.35}
      />
      <rect
        x={plot.x - 1.5}
        y={plot.y - 1.5}
        width={PW + 3}
        height={PH + 3}
        rx={3}
        fill="none"
        stroke="#fff"
        strokeWidth={2}
      />
      <g className="sm-label" data-lx={plot.x + PW / 2} data-ly={plot.y - 3}>
        <path d="M-6-10L0 0 6-10Z" fill="#061633" />
        <rect
          x={-w / 2}
          y={-37}
          width={w}
          height={28}
          rx={8}
          fill="#061633"
          stroke="#fff"
          strokeWidth={2}
        />
        <text
          y={-18}
          textAnchor="middle"
          fill="#fff"
          fontSize={14}
          fontWeight={700}
        >
          {plot.label}
        </text>
      </g>
    </g>
  )
}
