import { useMemo } from "react"
import { MapPin } from "lucide-react"
import { motion } from "motion/react"
import { Modal } from "@/components/ui/modal"
import { StatusBadge } from "@/components/ui/status-badge"
import { buildSitePlan } from "@/features/site-map/site-plan"
import { SiteMap, useMapIdPrefix } from "@/features/site-map/site-map"
import type { ClientPlot } from "@/lib/client-api"
import type { PlotCategory } from "@/types/domain"
import { Card, pesos } from "./client-ui"

/**
 * The family-facing site plan: the same aerial map the office uses, built
 * from the cemetery's plots. Every status is visible so families can see the
 * surroundings; the category filter dims other plots, and only Available
 * plots can be reserved from the details sheet.
 */
export function ClientPlotMap({
  plots,
  cemetery,
  category,
  selectedId,
  onSelect,
}: {
  plots: ClientPlot[]
  cemetery: string
  category: PlotCategory | "All"
  selectedId: string | null
  onSelect: (plot: ClientPlot) => void
}) {
  const idPrefix = useMapIdPrefix()
  const cemeteryPlots = useMemo(
    () => plots.filter((p) => p.cemetery === cemetery),
    [plots, cemetery]
  )
  const cemeteryId = cemeteryPlots[0]?.cemetery_id ?? cemetery
  const plan = useMemo(
    () =>
      buildSitePlan(
        cemeteryPlots.map((p) => ({
          id: p.id,
          label: p.plot_number,
          section: p.section,
          row: p.row,
          column: p.column,
          status: p.status,
          category: p.type,
          groupName: p.group_name ?? undefined,
        })),
        // The same park as the office map: a cemetery's layout doesn't change
        // with the screen; the 3D camera frames it for portrait instead.
        { seedKey: cemeteryId, name: cemetery }
      ),
    [cemeteryPlots, cemeteryId, cemetery]
  )
  const visibleIds = useMemo(
    () =>
      category === "All"
        ? null
        : new Set(
            cemeteryPlots.filter((p) => p.type === category).map((p) => p.id)
          ),
    [category, cemeteryPlots]
  )

  if (cemeteryPlots.length === 0) {
    return (
      <Card>
        <p className="text-sm text-deep/70">
          No plots have been laid out in this cemetery yet.
        </p>
      </Card>
    )
  }

  return (
    <div className="space-y-2">
      <SiteMap
        compact
        plan={plan}
        idPrefix={idPrefix}
        selectedId={selectedId}
        onSelect={(id) => {
          const plot = id ? cemeteryPlots.find((p) => p.id === id) : undefined
          if (plot) onSelect(plot)
        }}
        visibleIds={visibleIds}
        ariaLabel={`Plot map for ${cemetery}`}
        className="h-[min(68vh,560px)] min-h-[380px]"
      />
      <p className="px-1 text-[11px] text-deep/55">
        Pinch or use + / − to zoom, drag to move. Tap a plot to see it — green
        plots are available to reserve.
      </p>
    </div>
  )
}

/** Bottom sheet shown after tapping a cell on the family-facing map. */
export function ClientPlotDetailsSheet({
  plot,
  onClose,
  onReserve,
}: {
  plot: ClientPlot
  onClose: () => void
  onReserve: (plot: ClientPlot) => void
}) {
  const canReserve = plot.status === "Available"

  return (
    <Modal
      open
      onClose={onClose}
      title={`Plot ${plot.plot_number}`}
      description={`${plot.cemetery} — ${plot.location}`}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <StatusBadge status={plot.status} />
          <p className="text-xl font-bold text-navy">{pesos(plot.price)}</p>
        </div>

        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <dt className="text-[10px] tracking-wide text-deep/50 uppercase">
              Section
            </dt>
            <dd className="font-medium">{plot.section}</dd>
          </div>
          <div>
            <dt className="text-[10px] tracking-wide text-deep/50 uppercase">
              Row / Column
            </dt>
            <dd className="font-medium">
              {plot.row} / {plot.column}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] tracking-wide text-deep/50 uppercase">
              Size
            </dt>
            <dd className="font-medium">{plot.size}</dd>
          </div>
          <div>
            <dt className="text-[10px] tracking-wide text-deep/50 uppercase">
              Type
            </dt>
            <dd className="font-medium">{plot.type}</dd>
          </div>
          {plot.group_name && (
            <div>
              <dt className="text-[10px] tracking-wide text-deep/50 uppercase">
                Group
              </dt>
              <dd className="font-medium">{plot.group_name}</dd>
            </div>
          )}
        </dl>

        <p className="flex items-start gap-1.5 rounded-xl bg-cream px-3 py-2.5 text-[11px] text-deep/70">
          <MapPin size={12} className="mt-0.5 shrink-0" />
          {plot.cemetery} — {plot.location}
        </p>

        {canReserve ? (
          <motion.button
            type="button"
            onClick={() => onReserve(plot)}
            whileTap={{ scale: 0.98 }}
            className="client-primary-button w-full py-3 text-sm font-semibold"
          >
            Reserve this plot
          </motion.button>
        ) : (
          <p className="rounded-xl bg-cream px-3 py-2.5 text-xs text-deep/70">
            This plot is currently {plot.status.toLowerCase()} and can&apos;t be
            reserved right now. Pick a green plot on the map.
          </p>
        )}

        <button
          type="button"
          onClick={onClose}
          className="neu-button w-full py-1 text-xs font-medium text-deep/60"
        >
          Back to map
        </button>
      </div>
    </Modal>
  )
}
