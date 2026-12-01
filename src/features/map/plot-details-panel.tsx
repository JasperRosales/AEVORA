import { Crosshair, MapPinned, Pencil, Trash2, X } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import type { ReactNode } from "react"
import { cemeteryName } from "@/components/cemetery-selector"
import { Card } from "@/components/ui/card"
import { StatusBadge } from "@/components/ui/status-badge"
import type { SiteLayout } from "@/features/site-map/site-geometry"
import { PlotLocator } from "@/features/site-map/site-map"
import {
  MAP_STATUSES,
  mapCategoryColor,
  mapStatusColor,
} from "@/features/site-map/site-palette"
import { formatCurrency } from "@/lib/format"
import { EASE_OUT } from "@/lib/motion"
import type { Plot, PlotStatus, Reservation } from "@/types/domain"

const swap = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -6 },
  transition: { duration: 0.22, ease: EASE_OUT },
}

const BTN =
  "neu-button flex min-h-10 items-center justify-center gap-1.5 px-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45 [&>svg]:shrink-0"

/**
 * Left panel: the selected plot with a live map crop, its record, a status
 * palette and the actions that fit its state.
 */
export function PlotDetailsCard({
  plot,
  reservation,
  layout,
  idPrefix,
  onClose,
  onReserve,
  onViewReservation,
  onReviewReservation,
  onEdit,
  onDelete,
  onShowOnMap,
  onStatusChange,
  statusBusy,
  statusError,
}: {
  plot: Plot | null
  reservation: Reservation | null
  layout: SiteLayout
  idPrefix: string
  onClose: () => void
  onReserve: (plot: Plot) => void
  onViewReservation: (reservation: Reservation | null) => void
  onReviewReservation: (reservation: Reservation | null) => void
  onEdit: (plot: Plot) => void
  onDelete: (plot: Plot) => void
  onShowOnMap: (plot: Plot) => void
  onStatusChange: (plot: Plot, status: PlotStatus) => void
  statusBusy: boolean
  statusError: string | null
}) {
  return (
    <Card
      title={plot ? `Plot ${plot.plotNumber}` : "Plot details"}
      action={
        plot && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plot details"
            className="flex size-9 items-center justify-center rounded-lg text-deep/60 hover:bg-deep/10"
          >
            <X size={18} />
          </button>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {plot ? (
          <motion.div key={plot.id} {...swap} className="space-y-3">
            <div className="relative">
              <PlotLocator
                layout={layout}
                idPrefix={idPrefix}
                plotId={plot.id}
              />
              <span className="absolute bottom-2 left-2 rounded-md bg-navy/75 px-2 py-0.5 text-xs font-medium text-white">
                Section {plot.section} · Row {plot.row}, Plot {plot.column}
              </span>
            </div>

            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold text-white"
              style={{ background: mapStatusColor[plot.status] }}
            >
              {plot.status}
            </span>

            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
              <Row label="Cemetery">{cemeteryName(plot.cemeteryId)}</Row>
              <Row label="Plot type">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="size-2.5 rounded-[3px]"
                    style={{ background: mapCategoryColor[plot.type] }}
                  />
                  {plot.type}
                </span>
              </Row>
              <Row label="Size">{plot.size}</Row>
              <Row label="Price">{formatCurrency(plot.price)}</Row>
              {plot.groupName && <Row label="Group">{plot.groupName}</Row>}
              {plot.reservedFor && (
                <Row label="Reserved for">{plot.reservedFor}</Row>
              )}
              {reservation && (
                <>
                  <Row label="Reservation">{reservation.reservationNumber}</Row>
                  <Row label="Checking">
                    <StatusBadge status={reservation.verification} />
                  </Row>
                </>
              )}
            </dl>

            <div>
              <p className="mb-1.5 text-xs font-semibold tracking-wide text-deep/70 uppercase">
                Set status
              </p>
              <div className="flex flex-wrap gap-1.5">
                {MAP_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={statusBusy}
                    aria-pressed={plot.status === s}
                    onClick={() => onStatusChange(plot, s)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold text-white transition disabled:opacity-50 ${
                      plot.status === s
                        ? "ring-2 ring-navy ring-offset-2 ring-offset-cream"
                        : "opacity-80 hover:opacity-100"
                    }`}
                    style={{ background: mapStatusColor[s] }}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {statusBusy && (
                <p className="mt-1.5 text-xs text-deep/60">
                  Updating plot status…
                </p>
              )}
              {statusError && (
                <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                  {statusError}
                </p>
              )}
            </div>

            <div className="grid gap-2">
              <PrimaryAction
                plot={plot}
                reservation={reservation}
                onReserve={onReserve}
                onViewReservation={onViewReservation}
                onReviewReservation={onReviewReservation}
              />
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  className={BTN}
                  onClick={() => onShowOnMap(plot)}
                  title="Show on map"
                >
                  <Crosshair size={15} /> Map
                </button>
                <button
                  type="button"
                  className={BTN}
                  onClick={() => onEdit(plot)}
                  title="Edit plot details"
                >
                  <Pencil size={15} /> Edit
                </button>
                <button
                  type="button"
                  className={BTN}
                  onClick={() => onDelete(plot)}
                  title="Delete plot"
                >
                  <Trash2 size={15} /> Delete
                </button>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            {...swap}
            className="flex flex-col items-center gap-3 px-2 py-10 text-center"
          >
            <span className="flex size-12 items-center justify-center rounded-2xl bg-deep/10 text-deep">
              <MapPinned size={22} />
            </span>
            <p className="text-sm text-deep/70">
              Click any plot on the map, or search by plot number or name, to
              see its details here.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}

/** The one action that matters most for the plot's current state. */
function PrimaryAction({
  plot,
  reservation,
  onReserve,
  onViewReservation,
  onReviewReservation,
}: {
  plot: Plot
  reservation: Reservation | null
  onReserve: (plot: Plot) => void
  onViewReservation: (reservation: Reservation | null) => void
  onReviewReservation: (reservation: Reservation | null) => void
}) {
  const primary =
    "flex min-h-11 items-center justify-center rounded-xl bg-deep px-3 text-sm font-semibold text-cream shadow-[0_4px_0_rgba(6,22,51,.35)] transition hover:bg-navy active:translate-y-0.5"
  if (plot.status === "Available") {
    return (
      <button type="button" className={primary} onClick={() => onReserve(plot)}>
        Reserve this plot
      </button>
    )
  }
  const needsReview =
    plot.status === "Waiting for Checking" ||
    (reservation && reservation.verification !== "Verified")
  if (needsReview) {
    return (
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={primary}
          onClick={() => onReviewReservation(reservation)}
        >
          Review request
        </button>
        <button
          type="button"
          className={BTN}
          onClick={() => onViewReservation(reservation)}
        >
          View booking
        </button>
      </div>
    )
  }
  if (plot.status === "Reserved" || plot.status === "Occupied") {
    return (
      <button
        type="button"
        className={primary}
        onClick={() => onViewReservation(reservation)}
      >
        View reservation
      </button>
    )
  }
  return (
    <p className="rounded-xl bg-deep/5 px-3 py-2.5 text-xs text-deep/70">
      This plot is unavailable. Set it to Available to open it for reservation.
    </p>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-deep/60">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </>
  )
}
