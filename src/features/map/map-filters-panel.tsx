import { FilterX, ListChecks, LocateFixed, Search } from "lucide-react"
import { useMemo, type ReactNode } from "react"
import { Card } from "@/components/ui/card"
import {
  MAP_CATEGORIES,
  MAP_STATUSES,
  mapCategoryColor,
  mapStatusColor,
} from "@/features/site-map/site-palette"
import type { Plot, PlotCategory, PlotStatus } from "@/types/domain"

export interface MapFilters {
  section: string
  statuses: ReadonlySet<PlotStatus>
  types: ReadonlySet<PlotCategory>
  /** Free text (list view): plot number or the name it is held for. */
  search: string
}

export const NO_FILTERS: MapFilters = {
  section: "",
  statuses: new Set(),
  types: new Set(),
  search: "",
}

export function hasFilters(f: MapFilters): boolean {
  return !!(f.section || f.statuses.size || f.types.size || f.search.trim())
}

export function matchesFilters(p: Plot, f: MapFilters): boolean {
  const q = f.search.trim().toLowerCase()
  return (
    (!f.section || p.section === f.section) &&
    (!f.statuses.size || f.statuses.has(p.status)) &&
    (!f.types.size || f.types.has(p.type)) &&
    (!q ||
      p.plotNumber.toLowerCase().includes(q) ||
      !!p.reservedFor?.toLowerCase().includes(q))
  )
}

export function toggled<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

const H3 = "mb-2 text-xs font-semibold tracking-wide text-deep/70 uppercase"

function Check({
  checked,
  onChange,
  swatch,
  round,
  label,
  count,
}: {
  checked: boolean
  onChange: () => void
  swatch: string
  round?: boolean
  label: string
  count: number
}) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-sm hover:bg-deep/5">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="size-4 accent-deep"
      />
      <span
        className={`inline-block size-3 shrink-0 ${round ? "rounded-full" : "rounded-[3px]"}`}
        style={{ background: swatch }}
      />
      <span className="min-w-0 flex-1 leading-tight">{label}</span>
      <span className="text-deep/55 tabular-nums">{count}</span>
    </label>
  )
}

function Action({
  icon,
  label,
  onClick,
  disabled,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="neu-button flex min-h-[70px] flex-col items-center justify-center gap-1.5 px-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
    >
      {icon}
      {label}
    </button>
  )
}

/**
 * Right-hand panel: section, status and plot-type filters with live counts,
 * plus quick actions. Counts follow the section filter, like the office plan.
 */
export function MapFiltersPanel({
  plots,
  sections,
  filters,
  onChange,
  onLocate,
  onNextAvailable,
  onResetView,
}: {
  plots: Plot[]
  sections: string[]
  filters: MapFilters
  onChange: (next: MapFilters) => void
  onLocate?: () => void
  onNextAvailable?: () => void
  onResetView?: () => void
}) {
  const counts = useMemo(() => {
    const inSection = plots.filter(
      (p) => !filters.section || p.section === filters.section
    )
    const status = new Map<string, number>()
    const type = new Map<string, number>()
    for (const p of inSection) {
      status.set(p.status, (status.get(p.status) ?? 0) + 1)
      type.set(p.type, (type.get(p.type) ?? 0) + 1)
    }
    return { status, type }
  }, [plots, filters.section])

  return (
    <Card title="Filters">
      <div className="space-y-4">
        <div>
          <h3 className={H3}>Section</h3>
          <select
            value={filters.section}
            onChange={(e) => onChange({ ...filters, section: e.target.value })}
            className="h-10 w-full rounded-xl border border-deep/25 bg-cream px-3 text-sm"
          >
            <option value="">All sections</option>
            {sections.map((s) => (
              <option key={s} value={s}>
                Section {s}
              </option>
            ))}
          </select>
        </div>

        <div className="border-t border-deep/10 pt-3">
          <h3 className={H3}>Status</h3>
          {MAP_STATUSES.map((s) => (
            <Check
              key={s}
              round
              label={s}
              swatch={mapStatusColor[s]}
              count={counts.status.get(s) ?? 0}
              checked={filters.statuses.has(s)}
              onChange={() =>
                onChange({ ...filters, statuses: toggled(filters.statuses, s) })
              }
            />
          ))}
        </div>

        <div className="border-t border-deep/10 pt-3">
          <h3 className={H3}>Plot type</h3>
          {MAP_CATEGORIES.map((t) => (
            <Check
              key={t}
              label={t}
              swatch={mapCategoryColor[t]}
              count={counts.type.get(t) ?? 0}
              checked={filters.types.has(t)}
              onChange={() =>
                onChange({ ...filters, types: toggled(filters.types, t) })
              }
            />
          ))}
        </div>

        <div className="border-t border-deep/10 pt-3">
          <h3 className={H3}>Quick actions</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <Action
              icon={<Search size={18} />}
              label="Locate plot"
              onClick={() => onLocate?.()}
              disabled={!onLocate}
            />
            <Action
              icon={<ListChecks size={18} />}
              label="Next available"
              onClick={() => onNextAvailable?.()}
              disabled={!onNextAvailable}
            />
            <Action
              icon={<FilterX size={18} />}
              label="Clear filters"
              onClick={() => onChange(NO_FILTERS)}
              disabled={!hasFilters(filters)}
            />
            <Action
              icon={<LocateFixed size={18} />}
              label="Reset view"
              onClick={() => onResetView?.()}
              disabled={!onResetView}
            />
          </div>
        </div>
      </div>
    </Card>
  )
}
