import { motion } from "motion/react"
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react"
import {
  chartAccent,
  chartDeep,
  chartInk,
  chartTint,
  chartTrack,
  compactPeso,
  inkOn,
  niceTicks,
  sharePct,
} from "@/lib/chart"
import { EASE_OUT } from "@/lib/motion"

/**
 * Dashboard charts drawn to fit the cream "soft UI": hairline grids, thin
 * teal marks, a navy tooltip on hover or keyboard focus, and a hidden table
 * so every value is also reachable without the chart.
 */

export interface Datum {
  label: string
  value: number
}

export interface Part {
  label: string
  value: number
  color: string
}

/** Width of an element, kept current as it resizes. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // The observer reports the first size as soon as it starts observing.
    const ro = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry.contentRect.width))
    )
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

/** Hover index, also driven by ← / → while the chart has focus. */
function useActive(count: number) {
  const [active, setActive] = useState<number | null>(null)
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") return setActive(null)
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
    e.preventDefault()
    const step = e.key === "ArrowLeft" ? -1 : 1
    setActive((i) => Math.min(count - 1, Math.max(0, (i ?? count) + step)))
  }
  return {
    active,
    setActive,
    focus: {
      tabIndex: 0,
      onKeyDown,
      onFocus: () => setActive((i) => i ?? count - 1),
      onBlur: () => setActive(null),
    },
  }
}

export function ChartEmpty() {
  return (
    <p className="py-16 text-center text-xs text-deep/50">
      No data to display yet.
    </p>
  )
}

/** The value leads, the label follows; kept inside the chart's width. */
function Tooltip({
  x,
  y,
  width,
  value,
  label,
  swatch,
}: {
  x: number
  y: number
  width: number
  value: ReactNode
  label: ReactNode
  swatch?: string
}) {
  const left = Math.min(Math.max(x, 72), Math.max(72, width - 72))
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-navy px-2.5 py-1.5 whitespace-nowrap text-cream shadow-[0_8px_18px_rgba(6,22,51,0.28)]"
      style={{ left, top: y - 10 }}
    >
      <strong className="block text-[13px] leading-tight tabular-nums">
        {value}
      </strong>
      <span className="flex items-center gap-1.5 text-[11px] text-cream/75">
        {swatch && (
          <span
            className="h-0.5 w-3 rounded-full"
            style={{ background: swatch }}
          />
        )}
        {label}
      </span>
    </div>
  )
}

/** Screen-reader table twin of a chart. */
function DataTable({ caption, rows }: { caption: string; rows: string[][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r[0]}>
            {r.map((c, i) => (i ? <td key={i}>{c}</td> : <th key={i}>{c}</th>))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const FOCUS_RING =
  "rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-teal/60 focus-visible:ring-offset-4 focus-visible:ring-offset-cream"

/** Plot frame for one-axis charts: round ticks from 0 and room for labels. */
function frame(data: Datum[], width: number, height: number) {
  const ticks = niceTicks(Math.max(0, ...data.map((d) => d.value)))
  const top = ticks[ticks.length - 1]
  const tickText = ticks.map(compactPeso)
  const pad = {
    top: 24,
    right: 14,
    bottom: 28,
    left: Math.max(...tickText.map((t) => t.length)) * 6.6 + 14,
  }
  const plotW = Math.max(10, width - pad.left - pad.right)
  const plotH = height - pad.top - pad.bottom
  return {
    ticks,
    tickText,
    pad,
    plotW,
    plotH,
    base: pad.top + plotH,
    y: (v: number) => pad.top + plotH * (1 - v / top),
  }
}

type Frame = ReturnType<typeof frame>

/** Gridlines, y ticks and every k-th x label (always the latest one). */
function Axes({
  f,
  width,
  height,
  labels,
  xAt,
  active,
}: {
  f: Frame
  width: number
  height: number
  labels: string[]
  xAt: (i: number) => number
  active: number | null
}) {
  const n = labels.length
  const longest = Math.max(...labels.map((l) => l.length))
  const labelW = longest * 6.6 + 26
  const every = Math.max(1, Math.ceil((n * labelW) / f.plotW))
  return (
    <g fontSize={11} fill={chartInk.secondary}>
      {f.ticks.map((t, i) => (
        <g key={t}>
          <line
            x1={f.pad.left}
            x2={width - f.pad.right}
            y1={f.y(t)}
            y2={f.y(t)}
            stroke={i === 0 ? chartInk.baseline : chartInk.grid}
          />
          <text
            x={f.pad.left - 10}
            y={f.y(t) + 4}
            textAnchor="end"
            className="tabular-nums"
          >
            {f.tickText[i]}
          </text>
        </g>
      ))}
      {labels.map((l, i) =>
        i === active ||
        ((n - 1 - i) % every === 0 &&
          (active === null || Math.abs(xAt(i) - xAt(active)) > labelW)) ? (
          <text
            key={`${l}-${i}`}
            x={xAt(i)}
            y={height - 8}
            textAnchor={
              n > 1 && i === n - 1
                ? "end"
                : n > 1 && i === 0
                  ? "start"
                  : "middle"
            }
            fill={i === active ? chartInk.primary : chartInk.secondary}
            fontWeight={i === active ? 600 : 400}
          >
            {l}
          </text>
        ) : null
      )}
    </g>
  )
}

/** A direct label with a surface halo so it reads over lines and grid. */
function PointLabel({
  x,
  y,
  text,
  anchor = "middle",
  delay = 0,
}: {
  x: number
  y: number
  text: string
  anchor?: "start" | "middle" | "end"
  delay?: number
}) {
  return (
    <motion.text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={11}
      fontWeight={600}
      fill={chartInk.primary}
      stroke={chartInk.surface}
      strokeWidth={3}
      paintOrder="stroke"
      className="tabular-nums"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, delay }}
    >
      {text}
    </motion.text>
  )
}

/** Anchor a label so it stays inside the chart near either edge. */
function edgeAnchor(x: number, width: number): "start" | "middle" | "end" {
  return x > width - 28 ? "end" : x < 28 ? "start" : "middle"
}

function edgeX(x: number, width: number): number {
  const a = edgeAnchor(x, width)
  return a === "end" ? x + 6 : a === "start" ? x - 6 : x
}

/** Index of the slot under the pointer, from its x within the plot. */
function indexAt(
  e: PointerEvent<SVGRectElement>,
  f: Frame,
  n: number,
  mode: "point" | "slot"
) {
  const svg = e.currentTarget.ownerSVGElement!.getBoundingClientRect()
  const t = (e.clientX - svg.left - f.pad.left) / f.plotW
  const i = mode === "slot" ? Math.floor(t * n) : Math.round(t * (n - 1))
  return Math.min(n - 1, Math.max(0, i))
}

/**
 * A smooth line through the points that never overshoots them (monotone
 * cubic, Fritsch–Carlson), so a peak on the curve is a peak in the data.
 */
function smoothPath(pts: { x: number; y: number }[]): string {
  const n = pts.length
  const f = (v: number) => v.toFixed(1)
  if (n < 3)
    return pts.map((p, i) => `${i ? "L" : "M"}${f(p.x)},${f(p.y)}`).join("")
  const m = pts
    .slice(0, -1)
    .map((p, i) => (pts[i + 1].y - p.y) / (pts[i + 1].x - p.x || 1))
  const t = pts.map((_, i) =>
    i === 0
      ? m[0]
      : i === n - 1
        ? m[n - 2]
        : m[i - 1] * m[i] <= 0
          ? 0
          : (m[i - 1] + m[i]) / 2
  )
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = t[i + 1] = 0
      continue
    }
    const a = t[i] / m[i]
    const b = t[i + 1] / m[i]
    const h = a * a + b * b
    if (h > 9) {
      const k = 3 / Math.sqrt(h)
      t[i] = k * a * m[i]
      t[i + 1] = k * b * m[i]
    }
  }
  let d = `M${f(pts[0].x)},${f(pts[0].y)}`
  for (let i = 0; i < n - 1; i++) {
    const p = pts[i]
    const q = pts[i + 1]
    const dx = (q.x - p.x) / 3
    d += `C${f(p.x + dx)},${f(p.y + t[i] * dx)} ${f(q.x - dx)},${f(q.y - t[i + 1] * dx)} ${f(q.x)},${f(q.y)}`
  }
  return d
}

/**
 * One series over time: a smooth 2px line over a soft wash, the latest
 * value and the peak labelled, and a crosshair readout for any point.
 */
export function TrendChart({
  data,
  formatValue,
  ariaLabel,
  height = 230,
}: {
  data: Datum[]
  formatValue: (value: number) => string
  ariaLabel: string
  height?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const wash = `wash${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const { active, setActive, focus } = useActive(data.length)
  if (data.length === 0) return <ChartEmpty />

  const n = data.length
  const f = frame(data, width, height)
  const xAt = (i: number) =>
    f.pad.left + (n === 1 ? f.plotW / 2 : (i / (n - 1)) * f.plotW)
  const pts = data.map((d, i) => ({ ...d, x: xAt(i), y: f.y(d.value) }))
  const line = smoothPath(pts)
  const area = `${line}L${pts[n - 1].x},${f.base}L${pts[0].x},${f.base}Z`
  const last = n - 1
  const peak = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0)
  const labelled =
    peak !== last && Math.abs(pts[peak].x - pts[last].x) > 64
      ? [peak, last]
      : [last]
  const signature = data.map((d) => `${d.label}:${d.value}`).join("|")
  const a = active === null ? null : pts[active]

  return (
    <div
      ref={ref}
      className={`relative ${FOCUS_RING}`}
      style={{ height }}
      aria-label={`${ariaLabel}. Use the arrow keys to read each point.`}
      role="figure"
      {...focus}
    >
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible">
          <defs>
            <linearGradient id={wash} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={chartAccent} stopOpacity={0.3} />
              <stop offset="0.6" stopColor={chartAccent} stopOpacity={0.08} />
              <stop offset="1" stopColor={chartAccent} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Axes
            f={f}
            width={width}
            height={height}
            labels={data.map((d) => d.label)}
            xAt={xAt}
            active={active}
          />
          <g key={signature}>
            <motion.path
              d={area}
              fill={`url(#${wash})`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.25, ease: EASE_OUT }}
            />
            <motion.path
              d={line}
              fill="none"
              stroke={chartAccent}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.9, ease: EASE_OUT }}
            />
            {labelled.map((i) => (
              <g key={i}>
                {i === last && (
                  <motion.circle
                    cx={pts[i].x}
                    cy={pts[i].y}
                    r={10}
                    fill={chartAccent}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.16 }}
                    transition={{ duration: 0.4, delay: 0.85 }}
                  />
                )}
                <motion.circle
                  cx={pts[i].x}
                  cy={pts[i].y}
                  r={4}
                  fill={chartAccent}
                  stroke={chartInk.surface}
                  strokeWidth={2}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.3, delay: 0.75 }}
                />
                <PointLabel
                  x={pts[i].x + (i === last && n > 1 ? 4 : 0)}
                  y={pts[i].y - 11}
                  text={compactPeso(pts[i].value)}
                  anchor={i === last && n > 1 ? "end" : "middle"}
                  delay={0.8}
                />
              </g>
            ))}
          </g>
          {a && (
            <g pointerEvents="none">
              <line
                x1={a.x}
                x2={a.x}
                y1={f.pad.top}
                y2={f.base}
                stroke={chartInk.baseline}
              />
              <circle
                cx={a.x}
                cy={a.y}
                r={5}
                fill={chartAccent}
                stroke={chartInk.surface}
                strokeWidth={2}
              />
            </g>
          )}
          <rect
            x={0}
            y={0}
            width={width}
            height={height}
            fill="transparent"
            onPointerMove={(e) => setActive(indexAt(e, f, n, "point"))}
            onPointerLeave={() => setActive(null)}
          />
        </svg>
      )}
      {a && (
        <Tooltip
          x={a.x}
          y={a.y}
          width={width}
          value={formatValue(a.value)}
          label={a.label}
          swatch={chartAccent}
        />
      )}
      <DataTable
        caption={ariaLabel}
        rows={data.map((d) => [d.label, formatValue(d.value)])}
      />
    </div>
  )
}

/** Column path: 4px rounded data-end, square on the baseline. */
function columnPath(x: number, w: number, top: number, base: number) {
  const r = Math.min(4, w / 2, base - top)
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`
}

/**
 * One series in columns (≤ 24px): the latest column in the accent, earlier
 * ones a light step of it, and a hairline at the average. Few columns are
 * all labelled; many get the latest and the peak, the rest read on hover.
 */
export function ColumnChart({
  data,
  formatValue,
  ariaLabel,
  describe = (d) => d.label,
  height = 230,
}: {
  data: Datum[]
  formatValue: (value: number) => string
  ariaLabel: string
  describe?: (d: Datum) => string
  height?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const { active, setActive, focus } = useActive(data.length)
  if (data.length === 0) return <ChartEmpty />

  const n = data.length
  const f = frame(data, width, height)
  const slot = f.plotW / n
  const bw = Math.min(24, Math.max(2, slot * 0.62))
  const xAt = (i: number) => f.pad.left + slot * i + slot / 2
  const last = n - 1
  const peak = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0)
  const labelled =
    n <= 8
      ? data.map((_, i) => i)
      : peak !== last && Math.abs(xAt(peak) - xAt(last)) > 60
        ? [peak, last]
        : [last]
  // A label sits above every column it spans, so it never cuts into one.
  const labelY = (i: number) => {
    const reach = 26
    const top = Math.min(
      ...data
        .map((d, j) => ({ d, j }))
        .filter(({ j }) => Math.abs(xAt(j) - xAt(i)) <= reach)
        .map(({ d }) => f.y(d.value))
    )
    return top - 7
  }
  const avg = data.reduce((s, d) => s + d.value, 0) / n
  const signature = data.map((d) => `${d.label}:${d.value}`).join("|")
  const a = active === null ? null : data[active]

  return (
    <div
      ref={ref}
      className={`relative ${FOCUS_RING}`}
      style={{ height }}
      aria-label={`${ariaLabel}. Use the arrow keys to read each column.`}
      role="figure"
      {...focus}
    >
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible">
          <Axes
            f={f}
            width={width}
            height={height}
            labels={data.map((d) => d.label)}
            xAt={xAt}
            active={active}
          />
          <g key={signature}>
            {data.map((d, i) => {
              const top = f.y(d.value)
              if (d.value <= 0) return null
              const strong = active === null ? i === last : active === i
              return (
                <motion.path
                  key={`${d.label}-${i}`}
                  d={columnPath(xAt(i) - bw / 2, bw, top, f.base)}
                  style={{ originY: 1 }}
                  initial={{ scaleY: 0, fill: chartTint }}
                  animate={{
                    scaleY: 1,
                    fill: strong || n <= 8 ? chartAccent : chartTint,
                  }}
                  transition={{
                    scaleY: {
                      duration: 0.55,
                      delay: 0.05 + i * Math.min(0.05, 0.6 / n),
                      ease: EASE_OUT,
                    },
                    fill: { duration: 0.15 },
                  }}
                />
              )
            })}
            {n > 2 && (
              <motion.g
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.4, delay: 0.6 }}
              >
                <line
                  x1={f.pad.left}
                  x2={width - f.pad.right}
                  y1={f.y(avg)}
                  y2={f.y(avg)}
                  stroke={chartInk.primary}
                  strokeOpacity={0.4}
                />
                <text
                  x={f.pad.left + 4}
                  y={f.y(avg) - 5}
                  fontSize={10.5}
                  fill={chartInk.secondary}
                  stroke={chartInk.surface}
                  strokeWidth={3}
                  paintOrder="stroke"
                  className="tabular-nums"
                >
                  avg {compactPeso(avg)}
                </text>
              </motion.g>
            )}
            {labelled.map((i) => {
              if (data[i].value <= 0) return null
              const top = f.y(data[i].value)
              const y = n <= 8 ? top - 7 : labelY(i)
              return (
                <g key={i}>
                  {/* A label lifted over a taller neighbour keeps a leader
                      down to its own column. */}
                  {top - 7 - y > 6 && (
                    <motion.line
                      x1={xAt(i)}
                      x2={xAt(i)}
                      y1={y + 4}
                      y2={top - 3}
                      stroke={chartInk.secondary}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.7 }}
                      transition={{ duration: 0.3, delay: 0.5 }}
                    />
                  )}
                  <PointLabel
                    x={edgeX(xAt(i), width)}
                    y={y}
                    text={compactPeso(data[i].value)}
                    anchor={edgeAnchor(xAt(i), width)}
                    delay={0.5}
                  />
                </g>
              )
            })}
          </g>
          <rect
            x={0}
            y={0}
            width={width}
            height={height}
            fill="transparent"
            onPointerMove={(e) => setActive(indexAt(e, f, n, "slot"))}
            onPointerLeave={() => setActive(null)}
          />
        </svg>
      )}
      {a && active !== null && (
        <Tooltip
          x={xAt(active)}
          y={f.y(a.value)}
          width={width}
          value={formatValue(a.value)}
          label={describe(a)}
          swatch={chartAccent}
        />
      )}
      <DataTable
        caption={ariaLabel}
        rows={data.map((d) => [describe(d), formatValue(d.value)])}
      />
    </div>
  )
}

/**
 * A meter per row, in the rows' own order: each bar is the row's share of
 * the whole (the track), with its count and share beside it.
 */
export function BarList({
  rows,
  ariaLabel,
}: {
  rows: Datum[]
  ariaLabel: string
}) {
  if (rows.length === 0) return <ChartEmpty />
  const total = rows.reduce((s, r) => s + r.value, 0)
  return (
    <ul aria-label={ariaLabel} className="space-y-2.5">
      {rows.map((r, i) => (
        <li key={r.label}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
            <span className="truncate font-medium text-deep">{r.label}</span>
            <span className="shrink-0 tabular-nums">
              <strong className="text-sm text-navy">{r.value}</strong>{" "}
              <span style={{ color: chartInk.secondary }}>
                · {sharePct(r.value, total)}%
              </span>
            </span>
          </div>
          <div
            className="h-2.5 overflow-hidden rounded-full"
            style={{ background: chartTrack }}
            role="img"
            aria-label={`${r.label}: ${r.value} of ${total}`}
          >
            <motion.div
              className="h-full rounded-full"
              style={{
                background: `linear-gradient(90deg, ${chartAccent}, ${chartDeep})`,
              }}
              initial={{ width: 0 }}
              animate={{ width: `${total ? (r.value / total) * 100 : 0}%` }}
              transition={{ duration: 0.6, delay: i * 0.06, ease: EASE_OUT }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

/**
 * A single ratio as a ring: the share filled in the accent on a light
 * track of the same hue, the figure in the middle.
 */
export function RingMeter({
  value,
  caption,
  size = 132,
}: {
  /** 0–100. */
  value: number
  caption: string
  size?: number
}) {
  const grad = `ring${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const r = 52
  const pct = Math.max(0, Math.min(100, value))
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        viewBox="0 0 120 120"
        width={size}
        height={size}
        role="img"
        aria-label={`${pct}% ${caption}`}
      >
        <defs>
          <linearGradient id={grad} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={chartAccent} />
            <stop offset="1" stopColor={chartDeep} />
          </linearGradient>
        </defs>
        <circle
          cx={60}
          cy={60}
          r={r}
          fill="none"
          stroke={chartTrack}
          strokeWidth={11}
        />
        {pct > 0 && (
          <motion.circle
            key={pct}
            cx={60}
            cy={60}
            r={r}
            fill="none"
            stroke={`url(#${grad})`}
            strokeWidth={11}
            strokeLinecap="round"
            transform="rotate(-90 60 60)"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: pct / 100 }}
            transition={{ duration: 0.9, ease: EASE_OUT }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[28px] leading-none font-bold text-navy">
          {pct}%
        </span>
        <span
          className="mt-1 text-[11px]"
          style={{ color: chartInk.secondary }}
        >
          {caption}
        </span>
      </div>
    </div>
  )
}

/**
 * One whole split into parts, separated by 2px of surface. `tall` prints
 * each part's share inside it where it fits; `thin` carries no text (the
 * figures sit beside it). Every part has a tooltip on hover and focus.
 */
export function SegmentedBar({
  parts,
  ariaLabel,
  size = "thin",
  unit = "",
}: {
  parts: Part[]
  ariaLabel: string
  size?: "thin" | "tall"
  /** Word after the count in the tooltip, e.g. "plots". */
  unit?: string
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const total = parts.reduce((s, p) => s + p.value, 0)
  const shown = parts.filter((p) => p.value > 0)
  const room = width - Math.max(0, shown.length - 1) * 2
  const spans = shown.map((p) => (total ? (p.value / total) * room : 0))
  const centre = (k: number) =>
    spans.slice(0, k).reduce((s, w) => s + w + 2, 0) + spans[k] / 2
  const tall = size === "tall"
  const a = active === null ? null : shown[active]

  return (
    <div ref={ref} className="relative">
      <div
        role="img"
        aria-label={`${ariaLabel}: ${parts.map((p) => `${p.label} ${p.value}`).join(", ")}`}
        className={`flex gap-[2px] ${tall ? "h-7" : "h-2 overflow-hidden rounded-full"}`}
      >
        {total === 0 && (
          <span className="h-full w-full rounded-full bg-navy/10" />
        )}
        {shown.map((p, k) => {
          const pct = `${sharePct(p.value, total)}%`
          const fits = tall && spans[k] >= pct.length * 7.5 + 12
          return (
            <motion.span
              key={p.label}
              tabIndex={0}
              aria-label={`${p.label}: ${p.value}${unit ? ` ${unit}` : ""}, ${pct}`}
              className={`flex h-full min-w-0 basis-0 items-center overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-navy/50 ${tall ? "rounded-[4px] px-2" : ""}`}
              style={{ background: p.color }}
              initial={{ flexGrow: 0 }}
              animate={{
                flexGrow: p.value,
                opacity: active === null || active === k ? 1 : 0.5,
              }}
              transition={{
                flexGrow: { duration: 0.6, delay: k * 0.06, ease: EASE_OUT },
                opacity: { duration: 0.15 },
              }}
              onPointerEnter={() => setActive(k)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(k)}
              onBlur={() => setActive(null)}
            >
              {fits && (
                <span
                  className="text-[11px] font-semibold tabular-nums"
                  style={{ color: inkOn(p.color) }}
                >
                  {pct}
                </span>
              )}
            </motion.span>
          )
        })}
      </div>
      {a && active !== null && (
        <Tooltip
          x={centre(active)}
          y={0}
          width={width}
          value={`${a.value}${unit ? ` ${unit}` : ""} · ${sharePct(a.value, total)}%`}
          label={a.label}
          swatch={a.color}
        />
      )}
    </div>
  )
}

/** Legend for parts: a rect swatch (bars are rects) and the name. */
export function PartsLegend({ parts }: { parts: Part[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {parts.map((p) => (
        <span
          key={p.label}
          className="flex items-center gap-1.5 text-[11px]"
          style={{ color: chartInk.secondary }}
        >
          <span
            className="size-2.5 rounded-[3px]"
            style={{ background: p.color }}
          />
          {p.label}
        </span>
      ))}
    </div>
  )
}
