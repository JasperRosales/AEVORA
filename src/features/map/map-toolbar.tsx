import { Plus, Search } from "lucide-react"
import { motion } from "motion/react"
import { Card } from "@/components/ui/card"
import type { Cemetery } from "@/types/domain"

type View = "Map" | "List"

/** Cemetery picker, live caption, list search, Add plots and Map/List. */
export function MapToolbar({
  cemeteries,
  cemeteryId,
  onCemetery,
  caption,
  view,
  onView,
  search,
  onSearch,
  onAddPlots,
}: {
  cemeteries: Cemetery[]
  cemeteryId: string
  onCemetery: (id: string) => void
  caption: string
  view: View
  onView: (view: View) => void
  search: string
  onSearch: (search: string) => void
  onAddPlots: () => void
}) {
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={cemeteryId}
          aria-label="Cemetery"
          onChange={(e) => onCemetery(e.target.value)}
          className="h-10 rounded-xl border border-deep/30 bg-cream px-3 text-sm font-semibold"
        >
          {cemeteries.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <p className="min-w-0 flex-1 text-xs text-deep">{caption}</p>
        {view === "List" && (
          <div className="relative">
            <Search
              size={14}
              className="absolute top-1/2 left-3 -translate-y-1/2 text-deep/50"
            />
            <input
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              placeholder="Plot number or name…"
              aria-label="Search plots"
              className="h-10 rounded-xl border border-deep/30 bg-cream pr-3 pl-9 text-sm"
            />
          </div>
        )}
        <button
          type="button"
          onClick={onAddPlots}
          className="neu-button flex h-10 items-center gap-1.5 px-3 text-sm font-medium"
        >
          <Plus size={15} /> Add plots
        </button>
        <div className="flex overflow-hidden rounded-xl border border-deep/30">
          {(["Map", "List"] as const).map((v) => (
            <button
              key={v}
              onClick={() => onView(v)}
              aria-pressed={view === v}
              className={`relative h-10 px-3.5 text-sm transition-colors duration-200 ${view === v ? "text-cream" : "text-navy hover:bg-deep/5"}`}
            >
              {view === v && (
                <motion.span
                  layoutId="map-view-toggle"
                  transition={{ type: "spring", stiffness: 440, damping: 34 }}
                  className="absolute inset-0 bg-deep"
                />
              )}
              <span className="relative z-10">{v} view</span>
            </button>
          ))}
        </div>
      </div>
    </Card>
  )
}
