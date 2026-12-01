import { Card } from "@/components/ui/card"
import { RingMeter, SegmentedBar } from "@/components/ui/charts"
import { sharePct } from "@/lib/chart"
import { countByStatus } from "@/lib/format"
import { PLOT_STATUS_ORDER, plotStatusColor } from "@/lib/status"
import type { Plot } from "@/types/domain"

/**
 * Occupancy figure, the plots split by status, and a count per status.
 * Occupancy counts reserved and occupied plots.
 */
export function PlotOccupancySummary({ plots }: { plots: Plot[] }) {
  const counts = countByStatus(plots)
  const total = plots.length
  const occupancy = sharePct(
    (counts["Occupied"] ?? 0) + (counts["Reserved"] ?? 0),
    total
  )
  const parts = PLOT_STATUS_ORDER.map((status) => ({
    label: status,
    value: counts[status] ?? 0,
    color: plotStatusColor[status],
  }))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <RingMeter value={occupancy} caption="occupied" />
        <ul className="grid w-full flex-1">
          {parts.map((part) => (
            <li
              key={part.label}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-white/50"
            >
              <span
                className="size-2.5 shrink-0 rounded-[3px]"
                style={{ backgroundColor: part.color }}
              />
              <span className="truncate text-deep">{part.label}</span>
              <strong className="ml-auto tabular-nums">{part.value}</strong>
            </li>
          ))}
        </ul>
      </div>
      <SegmentedBar
        size="tall"
        parts={parts}
        unit="plots"
        ariaLabel="Plots by status"
      />
      <p className="text-[11px] text-deep/70">
        <strong className="text-navy">{total}</strong> plots · occupancy counts
        reserved and occupied plots
      </p>
    </div>
  )
}

export function OccupancyCard({ plots }: { plots: Plot[] }) {
  return (
    <Card title="Plot Occupancy Overview">
      <PlotOccupancySummary plots={plots} />
    </Card>
  )
}
