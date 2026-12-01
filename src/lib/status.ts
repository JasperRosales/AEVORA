import type { PlotStatus } from "@/types/domain"

/**
 * Single source of truth for status presentation.
 * Every status maps to one of four consistent color groups,
 * derived only from the Aevora palette (navy/deep/teal/cream).
 */

const positive = "bg-teal/30 text-deep" // success / confirmed / available
const inProgress = "bg-deep/15 text-deep" // pending / reserved / verification
const attention = "bg-navy text-cream" // needs action / rejected
const neutral = "bg-navy/10 text-navy/70" // inactive / muted states

export const statusBadgeStyles: Record<string, string> = {
  // Plots
  Available: "bg-green-100 text-green-800",
  Reserved: "bg-blue-100 text-blue-800",
  Occupied: "bg-red-100 text-red-800",
  "Waiting for Checking": "bg-yellow-100 text-yellow-800",
  Unavailable: "bg-gray-100 text-gray-500",
  // Reservations
  Pending: inProgress,
  "Under Verification": inProgress,
  Confirmed: positive,
  Cancelled: attention,
  // Verification
  "Under Review": inProgress,
  Verified: positive,
  "Requires Action": attention,
  // Payments
  Paid: positive,
  Overdue: attention,
  // Agreements / clients
  Active: positive,
  Inactive: neutral,
  Completed: "bg-teal/30 text-deep",
  // Reports
  Ready: positive,
  Processing: inProgress,
}

export function statusBadgeClass(status: string): string {
  return statusBadgeStyles[status] ?? neutral
}

/** Display order for plot statuses in every chart, legend and map. */
export const PLOT_STATUS_ORDER: PlotStatus[] = [
  "Available",
  "Reserved",
  "Occupied",
  "Waiting for Checking",
  "Unavailable",
]

/**
 * Plot status colours for charts and the map: the familiar green / blue /
 * red / amber, stepped to sit on the cream UI. Validated as a set (adjacent
 * pairs, colour-blind safe); amber is under 3:1 on cream, so status charts
 * always print their figures beside the marks.
 */
export const plotStatusColor: Record<PlotStatus, string> = {
  Available: "#2f8a57",
  Reserved: "#3b6db3",
  Occupied: "#c0453b",
  "Waiting for Checking": "#c98f16",
  Unavailable: "#9097a0",
}

export const plotStatusFill: Record<
  PlotStatus,
  { fill: string; fillOpacity?: number; stroke?: string }
> = {
  Available: { fill: plotStatusColor.Available },
  Reserved: { fill: plotStatusColor.Reserved },
  Occupied: { fill: plotStatusColor.Occupied },
  "Waiting for Checking": { fill: plotStatusColor["Waiting for Checking"] },
  Unavailable: { fill: "#f8fafc", stroke: "#9ca3af" },
}
