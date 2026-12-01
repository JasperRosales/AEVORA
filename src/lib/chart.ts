/**
 * Chart tokens and scale helpers shared by every dashboard chart, tuned for
 * the cream card surface so charts sit in the same palette as the rest of
 * the UI (navy / deep / teal / cream).
 */

export const chartInk = {
  /** Values and emphasised labels. */
  primary: "#061633",
  /** Axis ticks, legends, captions (5.3:1 on cream). */
  secondary: "#55657a",
  /** Hairline gridlines, one step off the surface. */
  grid: "#e3dfd1",
  /** Baseline and crosshair. */
  baseline: "#cfcab9",
  /** The card surface; also the gap and ring colour between marks. */
  surface: "#f4f2e8",
}

/** The one colour for single-series charts: the UI's teal accent. */
export const chartAccent = "#4f7894"
/** The accent's dark end (the UI's deep navy), for gradients. */
export const chartDeep = "#1f466b"
/** A light step of the accent: the context marks beside an emphasised one. */
export const chartTint = "#b4c6d2"
/** The empty track of a meter: the accent at its lightest. */
export const chartTrack = "#dde4e6"

/** White or navy, whichever reads better on a filled mark. */
export function inkOn(fill: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(fill.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
  // Contrast against white vs against navy (#061633, luminance ≈ 0.009).
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.059 ? "#ffffff" : chartInk.primary
}

/** Round axis ticks from 0: steps of 1, 2, 2.5 or 5 × 10ⁿ. */
export function niceTicks(max: number, target = 4): number[] {
  if (!(max > 0)) return [0, 1]
  const raw = max / target
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag
  // Whole numbers only for counts below one step.
  const s = Number.isInteger(max) && step < 1 ? 1 : step
  const ticks: number[] = []
  for (let v = 0; v < max + s * 0.999; v += s) ticks.push(+v.toFixed(6))
  if (ticks.length < 2) ticks.push(s)
  return ticks
}

/** Compact peso amounts for axes and labels: ₱0, ₱950, ₱12k, ₱1.2M. */
export function compactPeso(value: number): string {
  const a = Math.abs(value)
  if (a >= 1_000_000) return `₱${trim(value / 1_000_000)}M`
  if (a >= 1_000) return `₱${trim(value / 1_000)}k`
  return `₱${Math.round(value)}`
}

function trim(v: number): string {
  return Math.abs(v) >= 100 ? String(Math.round(v)) : String(+v.toFixed(1))
}

/** Share of a total as a whole percent, safe for an empty total. */
export function sharePct(value: number, total: number): number {
  return total ? Math.round((value / total) * 100) : 0
}
