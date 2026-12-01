import { Search, X } from "lucide-react"
import { useMemo, useState, type RefObject } from "react"
import type { PlacedPlot } from "./site-geometry"
import { PANEL } from "./site-map-controls"
import { mapStatusColor } from "./site-palette"

const collator = new Intl.Collator(undefined, { numeric: true })

/** Floating search: plot number first, then the name a plot is held for. */
export function SiteSearch({
  plots,
  onPick,
  inputRef,
  idPrefix,
}: {
  plots: PlacedPlot[]
  onPick: (id: string) => void
  inputRef: RefObject<HTMLInputElement | null>
  idPrefix: string
}) {
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const hits = useMemo(() => {
    const t = query.trim().toLowerCase()
    if (!t) return []
    const scored: [number, PlacedPlot][] = []
    for (const p of plots) {
      const label = p.label.toLowerCase()
      const score =
        label === t
          ? 0
          : label.startsWith(t)
            ? 1
            : label.includes(t)
              ? 2
              : p.holder?.toLowerCase().includes(t)
                ? 3
                : -1
      if (score >= 0) scored.push([score, p])
    }
    return scored
      .sort((a, b) => a[0] - b[0] || collator.compare(a[1].label, b[1].label))
      .slice(0, 8)
      .map(([, p]) => p)
  }, [plots, query])

  const pick = (p: PlacedPlot) => {
    onPick(p.id)
    setQuery(p.label)
    setOpen(false)
  }
  const listId = `${idPrefix}search-list`
  const showList = open && query.trim() !== ""

  return (
    <div className="absolute top-3 left-3 z-[3] w-[min(440px,calc(100%-78px))]">
      <div className={`flex h-11 items-center gap-2 rounded-xl px-3 ${PANEL}`}>
        <Search size={18} className="shrink-0 text-deep/60" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={
            showList && hits[active] ? `${idPrefix}hit-${active}` : undefined
          }
          aria-label="Search plots"
          placeholder="Search plot number or name…"
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault()
              setActive((i) => Math.min(hits.length - 1, i + 1))
            } else if (e.key === "ArrowUp") {
              e.preventDefault()
              setActive((i) => Math.max(0, i - 1))
            } else if (e.key === "Enter" && hits[active]) {
              pick(hits[active])
            } else if (e.key === "Escape") {
              setOpen(false)
            }
          }}
          className="sm-search-input h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-deep/45 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("")
              inputRef.current?.focus()
            }}
            className="flex size-7 items-center justify-center rounded-lg text-deep/50 hover:bg-cream"
          >
            <X size={15} />
          </button>
        )}
      </div>
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className={`mt-2 overflow-hidden rounded-xl ${PANEL}`}
        >
          {hits.length === 0 && (
            <li className="px-3.5 py-2.5 text-sm text-deep/60">
              No matching plots
            </li>
          )}
          {hits.map((p, i) => (
            <li
              key={p.id}
              id={`${idPrefix}hit-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(p)}
              className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-sm ${i === active ? "bg-cream" : ""}`}
            >
              <span className="min-w-0 truncate">
                <b>{p.label}</b>
                {p.holder && (
                  <span className="ml-2 text-deep/60">{p.holder}</span>
                )}
              </span>
              <span
                className="shrink-0 text-xs font-semibold"
                style={{ color: mapStatusColor[p.status] }}
              >
                {p.status}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
