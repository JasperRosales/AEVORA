import { LayoutGrid, Plus } from "lucide-react"
import { useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Card } from "@/components/ui/card"
import { updatePlotRow, useData } from "@/data/store"
import { CreateReservationModal } from "@/features/overview/overview-action-modals"
import {
  DeletePlotModal,
  EditPlotModal,
} from "@/features/shared/record-dialogs"
import { ReservationDetailsModal } from "@/features/shared/reservation-review-modal"
import { buildSitePlan } from "@/features/site-map/site-plan"
import type { SitePlot } from "@/features/site-map/site-types"
import {
  SiteMap,
  useMapIdPrefix,
  type SiteMapHandle,
} from "@/features/site-map/site-map"
import { fadeUp, pageSwap, stagger } from "@/lib/motion"
import { updatePlot } from "@/lib/neon-api"
import type { Plot, PlotStatus, Reservation } from "@/types/domain"
import {
  MapFiltersPanel,
  hasFilters,
  matchesFilters,
  NO_FILTERS,
  toggled,
  type MapFilters,
} from "./map-filters-panel"
import { MapKpis } from "./map-kpis"
import { MapToolbar } from "./map-toolbar"
import { PlotDetailsCard } from "./plot-details-panel"
import { PlotGridBuilderModal } from "./plot-grid-builder"
import { PlotListView } from "./plot-list-view"

const collator = new Intl.Collator(undefined, { numeric: true })

/** Latest non-cancelled reservation for a plot (the map shows current state). */
function reservationForPlot(
  reservations: Reservation[],
  plot: Plot
): Reservation | null {
  const matches = reservations.filter(
    (r) =>
      r.cemeteryId === plot.cemeteryId &&
      r.plotNumber === plot.plotNumber &&
      r.status !== "Cancelled"
  )
  return matches.sort((a, b) => b.date.localeCompare(a.date))[0] ?? null
}

function toSitePlot(p: Plot): SitePlot {
  return {
    id: p.id,
    label: p.plotNumber,
    section: p.section,
    row: p.row,
    column: p.column,
    status: p.status,
    category: p.type,
    groupName: p.groupName,
    holder: p.reservedFor || undefined,
  }
}

/**
 * Cemetery map: KPI strip, then plot details | aerial site plan | filters.
 * The plan is generated from the plots in the database, so sections built
 * with the grid builder appear on it straight away.
 */
export function CemeteryMapPage() {
  const { cemeteries, plots, reservations } = useData()
  const [cemeteryId, setCemeteryId] = useState("")
  const activeCemeteryId = cemeteryId || cemeteries[0]?.id || ""
  const [filters, setFilters] = useState<MapFilters>(NO_FILTERS)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [view, setView] = useState<"Map" | "List">("Map")
  const [builderOpen, setBuilderOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [statusBusy, setStatusBusy] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [reservingPlot, setReservingPlot] = useState<Plot | null>(null)
  const [editingPlot, setEditingPlot] = useState<Plot | null>(null)
  const [deletingPlot, setDeletingPlot] = useState<Plot | null>(null)
  const [reservationModal, setReservationModal] = useState<{
    reservation: Reservation
    mode: "view" | "review"
  } | null>(null)
  const mapRef = useRef<SiteMapHandle>(null)
  const idPrefix = useMapIdPrefix()

  const cemetery = cemeteries.find((c) => c.id === activeCemeteryId)
  const cemeteryPlots = useMemo(
    () => plots.filter((p) => p.cemeteryId === activeCemeteryId),
    [activeCemeteryId, plots]
  )
  const sections = useMemo(
    () =>
      [...new Set(cemeteryPlots.map((p) => p.section))].sort(collator.compare),
    [cemeteryPlots]
  )
  // Each cemetery has its own park style; the id keeps it stable per visit.
  const plan = useMemo(
    () =>
      buildSitePlan(cemeteryPlots.map(toSitePlot), {
        seedKey: activeCemeteryId,
        name: cemetery?.name,
      }),
    [cemeteryPlots, activeCemeteryId, cemetery?.name]
  )
  const filtered = useMemo(
    () => cemeteryPlots.filter((p) => matchesFilters(p, filters)),
    [cemeteryPlots, filters]
  )
  const visibleIds = useMemo(
    () => (hasFilters(filters) ? new Set(filtered.map((p) => p.id)) : null),
    [filtered, filters]
  )

  // The grid builder pre-fills the first unused letter, so "Add plots" makes a
  // new parcel instead of extending section A by accident.
  const nextSection = useMemo(() => {
    const used = new Set(sections)
    for (let i = 0; i < 26; i++) {
      const letter = String.fromCharCode(65 + i)
      if (!used.has(letter)) return letter
    }
    return "A"
  }, [sections])

  // Derived from the store by id: edits replace the row, the panel follows.
  const selected = useMemo(
    () =>
      selectedId
        ? (cemeteryPlots.find((p) => p.id === selectedId) ?? null)
        : null,
    [cemeteryPlots, selectedId]
  )
  const selectedReservation = useMemo(
    () => (selected ? reservationForPlot(reservations, selected) : null),
    [reservations, selected]
  )

  function selectPlot(id: string | null) {
    setSelectedId(id)
    setStatusError(null)
  }

  function showOnMap(id: string) {
    selectPlot(id)
    mapRef.current?.flyTo(id)
  }

  /** Next Available plot (that passes the filters) after the selected one. */
  function nextAvailable() {
    const order = plan.plots
    const start = order.findIndex((p) => p.id === selectedId)
    const ids = new Set(filtered.map((p) => p.id))
    const rotated = [...order.slice(start + 1), ...order.slice(0, start + 1)]
    const next = rotated.find((p) => p.status === "Available" && ids.has(p.id))
    if (next) showOnMap(next.id)
    else setNotice("No available plots match the current filters.")
  }

  async function changePlotStatus(plot: Plot, next: PlotStatus) {
    if (next === plot.status || statusBusy) return
    setStatusBusy(true)
    setStatusError(null)
    try {
      const updated = await updatePlot(plot.id, {
        status: next,
        // Freeing a plot must also release the family it was held for.
        ...(next === "Available" ? { reservedFor: "" } : {}),
      })
      updatePlotRow(updated)
      setNotice(`Plot ${updated.plotNumber} is now ${updated.status}.`)
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err))
    } finally {
      setStatusBusy(false)
    }
  }

  function openReservation(
    reservation: Reservation | null,
    mode: "view" | "review"
  ) {
    if (reservation) setReservationModal({ reservation, mode })
    else
      setNotice(
        mode === "view"
          ? "No reservation is linked to this plot yet."
          : "No information-checking request is linked to this plot yet."
      )
  }

  const filterPanel = (
    <MapFiltersPanel
      plots={cemeteryPlots}
      sections={sections}
      filters={filters}
      onChange={setFilters}
      onLocate={
        view === "Map" ? () => mapRef.current?.focusSearch() : undefined
      }
      onNextAvailable={view === "Map" ? nextAvailable : undefined}
      onResetView={view === "Map" ? () => mapRef.current?.home() : undefined}
    />
  )

  return (
    <motion.div
      variants={stagger(0.08, 0.03)}
      initial="hidden"
      animate="show"
      className="space-y-4"
    >
      <MapKpis plots={cemeteryPlots} />

      {notice && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start justify-between gap-3 rounded-xl bg-teal/20 px-4 py-3 text-sm text-deep"
        >
          <p>{notice}</p>
          <button
            onClick={() => setNotice(null)}
            className="shrink-0 text-xs font-semibold underline-offset-2 hover:underline"
          >
            Dismiss
          </button>
        </motion.div>
      )}

      <motion.div variants={fadeUp}>
        <MapToolbar
          cemeteries={cemeteries}
          cemeteryId={activeCemeteryId}
          onCemetery={(id) => {
            setCemeteryId(id)
            setFilters(NO_FILTERS)
            setSelectedId(null)
          }}
          caption={`${cemetery ? `${cemetery.location} · ` : ""}${
            hasFilters(filters)
              ? `${filtered.length} of ${cemeteryPlots.length} plots match the filters`
              : `${cemeteryPlots.length} plots in ${sections.length} sections`
          }`}
          view={view}
          onView={(v) => {
            setView(v)
            // The list's search box isn't shown on the map; don't let its
            // text keep dimming plots there.
            if (v === "Map") setFilters((f) => ({ ...f, search: "" }))
          }}
          search={filters.search}
          onSearch={(search) => setFilters({ ...filters, search })}
          onAddPlots={() => setBuilderOpen(true)}
        />
      </motion.div>

      <AnimatePresence mode="wait" initial={false}>
        {view === "List" ? (
          <motion.div
            key="list"
            variants={pageSwap}
            initial="hidden"
            animate="show"
            exit="exit"
            className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_280px]"
          >
            <PlotListView plots={filtered} />
            {filterPanel}
          </motion.div>
        ) : cemeteryPlots.length === 0 ? (
          <motion.div
            key="empty"
            variants={pageSwap}
            initial="hidden"
            animate="show"
            exit="exit"
          >
            <Card>
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                <LayoutGrid size={28} className="text-deep/30" />
                <p className="text-sm font-medium text-deep">
                  {cemeteries.length === 0
                    ? "Loading cemetery map…"
                    : "No plots laid out in this cemetery yet."}
                </p>
                {cemeteries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBuilderOpen(true)}
                    className="neu-button flex items-center gap-1.5 px-3 py-2 text-sm"
                  >
                    <Plus size={15} /> Build plot grid
                  </button>
                )}
              </div>
            </Card>
          </motion.div>
        ) : (
          <motion.div
            key="map"
            variants={pageSwap}
            initial="hidden"
            animate="show"
            exit="exit"
            className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-[290px_minmax(0,1fr)_280px]"
          >
            <SiteMap
              handleRef={mapRef}
              plan={plan}
              idPrefix={idPrefix}
              selectedId={selectedId}
              onSelect={selectPlot}
              visibleIds={visibleIds}
              statusFilter={filters.statuses}
              onStatusToggle={(s) =>
                setFilters({
                  ...filters,
                  statuses: toggled(filters.statuses, s),
                })
              }
              ariaLabel={`Map of ${cemetery?.name ?? "the cemetery"}`}
              className="h-[clamp(460px,72vh,800px)] md:col-span-2 xl:col-span-1 xl:col-start-2 xl:row-start-1"
            />
            <div className="xl:col-start-1 xl:row-start-1">
              <PlotDetailsCard
                plot={selected}
                reservation={selectedReservation}
                plan={plan}
                idPrefix={idPrefix}
                onClose={() => selectPlot(null)}
                onReserve={setReservingPlot}
                onViewReservation={(r) => openReservation(r, "view")}
                onReviewReservation={(r) => openReservation(r, "review")}
                onEdit={setEditingPlot}
                onDelete={setDeletingPlot}
                onShowOnMap={(p) => showOnMap(p.id)}
                onStatusChange={changePlotStatus}
                statusBusy={statusBusy}
                statusError={statusError}
              />
            </div>
            <div className="xl:col-start-3 xl:row-start-1">{filterPanel}</div>
          </motion.div>
        )}
      </AnimatePresence>

      {builderOpen && (
        <PlotGridBuilderModal
          cemeteryId={activeCemeteryId}
          initialSection={nextSection}
          onClose={() => setBuilderOpen(false)}
          onCreated={(message) => {
            setNotice(message)
            // Clear filters so the new plots are fully visible on the map.
            setFilters(NO_FILTERS)
          }}
        />
      )}

      {reservingPlot && (
        <CreateReservationModal
          open
          initialPlot={reservingPlot}
          onClose={() => setReservingPlot(null)}
          onCreated={(message) => {
            setNotice(message)
            setReservingPlot(null)
          }}
        />
      )}

      {reservationModal && (
        <ReservationDetailsModal
          key={`${reservationModal.reservation.id}-${reservationModal.mode}`}
          reservation={reservationModal.reservation}
          mode={reservationModal.mode}
          onClose={() => setReservationModal(null)}
          onUpdated={(message) => setNotice(message)}
        />
      )}

      {editingPlot && (
        <EditPlotModal
          record={editingPlot}
          onClose={() => setEditingPlot(null)}
        />
      )}

      {/* A deleted plot drops out of the store, so `selected` clears itself. */}
      <DeletePlotModal
        record={deletingPlot}
        onClose={() => setDeletingPlot(null)}
      />
    </motion.div>
  )
}
