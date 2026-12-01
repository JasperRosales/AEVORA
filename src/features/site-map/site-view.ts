import type { Ref } from "react"
import type { MapLayer } from "./site-palette"
import type { PlacedPlot, Pt, SitePlan } from "./site-types"

/** Camera commands both the flat plan and the 3D scene support. */
export interface MapViewHandle {
  flyTo: (x: number, y: number) => void
  home: () => void
  zoomBy: (factor: number) => void
  /** Moves the view centre without changing zoom (overview clicks). */
  centerOn: (x: number, y: number) => void
}

/** What the map shell hands to whichever view is showing. */
export interface MapViewProps {
  plan: SitePlan
  idPrefix: string
  layer: MapLayer
  visibleIds: Set<string> | null
  selected: PlacedPlot | null
  onSelect: (id: string | null) => void
  /** Mouse is over a plot (or left one): drives the shell's tooltip. */
  onHover: (plot: PlacedPlot | null, clientX: number, clientY: number) => void
  /** Ground area in view, in plan coordinates, for the overview inset. */
  onFootprint: (pts: Pt[]) => void
  handleRef: Ref<MapViewHandle>
  ariaLabel: string
}

export type MapView = "3d" | "plan"
