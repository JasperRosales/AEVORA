import { PLOT_CATEGORIES, plotCategoryStroke } from "@/lib/plot-category"
import type { PlotCategory, PlotStatus } from "@/types/domain"

/** Display order for statuses everywhere on the map page. */
export const MAP_STATUSES: PlotStatus[] = [
  "Available",
  "Reserved",
  "Occupied",
  "Waiting for Checking",
  "Unavailable",
]

export const MAP_CATEGORIES: PlotCategory[] = PLOT_CATEGORIES

/**
 * Status fills tuned to read on grass. Same hues as `plotStatusFill`, except
 * Unavailable is a mid grey: the near-white used in tables vanishes on lawn.
 */
export const mapStatusColor: Record<PlotStatus, string> = {
  Available: "#16a34a",
  Reserved: "#2563eb",
  Occupied: "#dc2626",
  "Waiting for Checking": "#eab308",
  Unavailable: "#8a9290",
}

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
