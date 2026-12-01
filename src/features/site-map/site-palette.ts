import { PLOT_CATEGORIES, plotCategoryStroke } from "@/lib/plot-category"
import { PLOT_STATUS_ORDER, plotStatusColor } from "@/lib/status"
import type { PlotCategory, PlotStatus } from "@/types/domain"

/** Display order for statuses everywhere on the map page. */
export const MAP_STATUSES: PlotStatus[] = PLOT_STATUS_ORDER

export const MAP_CATEGORIES: PlotCategory[] = PLOT_CATEGORIES

/** The same status colours as the dashboard charts, so the two always agree. */
export const mapStatusColor: Record<PlotStatus, string> = plotStatusColor

export const mapCategoryColor: Record<PlotCategory, string> = plotCategoryStroke

/** Short legend labels so the map legend fits on one line on tablets. */
export const statusShort: Record<PlotStatus, string> = {
  Available: "Available",
  Reserved: "Reserved",
  Occupied: "Occupied",
  "Waiting for Checking": "For checking",
  Unavailable: "Unavailable",
}

export type MapLayer = "status" | "type" | "aerial"

export const MAP_LAYERS: { id: MapLayer; label: string; hint: string }[] = [
  { id: "status", label: "Status", hint: "Colour plots by status" },
  { id: "type", label: "Plot type", hint: "Colour plots by category" },
  { id: "aerial", label: "Aerial", hint: "Hide colours, show the grounds" },
]
