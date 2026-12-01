import type { PlotCategory, PlotStatus } from "@/types/domain"

/** A plot as the map needs it — adapted from staff or client-portal rows. */
export interface SitePlot {
  id: string
  /** Full plot number, e.g. "A-101". */
  label: string
  section: string
  row: number
  column: number
  status: PlotStatus
  category: PlotCategory
  groupName?: string
  /** Who the plot is held for (staff data only); searchable. */
  holder?: string
}

export interface Pt {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** Plan coordinates: x to the east, y to the south; a plot is 12 × 14. */
export interface PlacedPlot extends SitePlot {
  x: number
  y: number
}

export interface SectionGeom {
  name: string
  bed: Rect
  lawns: Rect[]
  labelX: number
  labelY: number
  count: number
}

/** An asphalt road or gravel walk as a centre line. */
export interface Line {
  pts: Pt[]
  closed?: boolean
  width: number
  /** Draw a dashed centre line (main roads). */
  dashed?: boolean
}

export type Feature =
  | { kind: "chapel"; x: number; y: number; scale: number }
  | { kind: "fountain"; x: number; y: number; r: number }
  | { kind: "gazebo"; x: number; y: number; r: number }
  | { kind: "flowerbed"; x: number; y: number; r: number }
  /** Wall of apartment niches (columbarium); `vertical` runs north–south. */
  | {
      kind: "niches"
      x: number
      y: number
      w: number
      h: number
      vertical: boolean
    }

export interface Plaza {
  x: number
  y: number
  r: number
  /** "asphalt" is a turning circle at the end of a road, drawn as road. */
  surface: "gravel" | "lawn" | "paving" | "asphalt"
}

export interface CarPark extends Rect {
  cars: { x: number; y: number; color: string }[]
}

export interface Tree {
  x: number
  y: number
  r: number
  /** Foliage shade, 0–3. */
  k: number
  /** Inside the park wall (outer trees may skip shadows on light devices). */
  inside?: boolean
}

export interface SiteLabel {
  x: number
  y: number
  text: string
  tone: string
  /** Shrink to this world width when zoomed out (section labels). */
  fitWidth?: number
  /** 3D anchor (plan x/y and height); defaults to (x, y) at 6 units. */
  at?: { x: number; y: number; h: number }
  /**
   * 3D: the same text is on a sign this wide at the anchor, so the label
   * hides once the camera is close enough to read the sign itself.
   */
  sign?: number
}

export type MapStyle = "chapel" | "lake" | "terraces" | "grid"

/**
 * Everything both renderers draw — the flat plan and the 3D scene read the
 * same plan, so they always agree.
 */
export interface SitePlan {
  /** Changes only when the park's shape or name changes (not on status edits). */
  key: string
  style: MapStyle
  seedKey: string
  /** Cemetery name, on the sign over the entrance. */
  name: string
  plots: PlacedPlot[]
  byId: Map<string, PlacedPlot>
  sections: SectionGeom[]
  /** Park outline (lawn edge), closed polygon. */
  boundary: Pt[]
  /** The perimeter wall: the boundary as open runs, cut at the entrance. */
  walls: Pt[][]
  /** Small piers along the wall. */
  piers: Pt[]
  roads: Line[]
  walks: Line[]
  water: Pt[][]
  /** Islands drawn over water. */
  islands: Pt[][]
  plazas: Plaza[]
  features: Feature[]
  carParks: CarPark[]
  /** Middle of the entrance opening, on the boundary. */
  gate: Pt
  trees: Tree[]
  labels: SiteLabel[]
  /** Area the "home" view frames. */
  bounds: Rect
}
