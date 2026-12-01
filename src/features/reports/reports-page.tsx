import { CalendarCheck, CreditCard, FileSignature, Users } from "lucide-react"
import { useState } from "react"
import { motion } from "motion/react"
import { Card } from "@/components/ui/card"
import {
  BarList,
  ChartEmpty,
  ColumnChart,
  PartsLegend,
  SegmentedBar,
  TrendChart,
} from "@/components/ui/charts"
import { KpiTile } from "@/components/ui/kpi-tile"
import { insertReport, useData } from "@/data/store"
import { chartAccent, chartDeep, chartTrack } from "@/lib/chart"
import { formatCurrency } from "@/lib/format"
import { PLOT_STATUS_ORDER, plotStatusColor } from "@/lib/status"
import { EASE_OUT, fadeUp, stagger } from "@/lib/motion"
import { createReport } from "@/lib/neon-api"
import { ReportPreviewModal } from "@/features/overview/overview-report-preview"
import { PlotOccupancySummary } from "@/features/overview/overview-occupancy"
import type { Payment, Plot } from "@/types/domain"
import type { Report } from "@/features/overview/overview-reports"

function groupRevenue(list: Payment[], mode: "week" | "month" | "year") {
  const map = new Map<string, number>()
  for (const p of list) {
    if (p.status !== "Paid") continue
    const d = new Date(p.date)
    const [sortKey, label] =
      mode === "year"
        ? [new Date(d.getFullYear(), 0, 1).getTime(), String(d.getFullYear())]
        : mode === "month"
          ? [
              new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
              d.toLocaleDateString("en-US", {
                month: "short",
                year: "2-digit",
              }),
            ]
          : (() => {
              const weekStart = new Date(d)
              weekStart.setDate(d.getDate() - d.getDay())
              return [
                weekStart.getTime(),
                weekStart.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                }),
              ]
            })()

    const k = `${sortKey}|${label}`
    map.set(k, (map.get(k) ?? 0) + p.amount)
  }
  return [...map.entries()]
    .sort(([a], [b]) => parseInt(a) - parseInt(b))
    .map(([k, amount]) => ({ label: k.split("|")[1], amount }))
}

function buildFilteredPaymentsReport(
  payments: Payment[],
  cemeteryLabel: string,
  monthLabel: string
): Report {
  const paid = payments
    .filter((payment) => payment.status === "Paid")
    .reduce((sum, payment) => sum + payment.amount, 0)
  const pending = payments
    .filter((payment) => payment.status !== "Paid")
    .reduce((sum, payment) => sum + payment.amount, 0)
  const statusCounts = ["Paid", "Pending", "Overdue"].map((status) => ({
    label: status,
    value: String(
      payments.filter((payment) => payment.status === status).length
    ),
  }))

  return {
    type: "Payments",
    summary: [
      { label: "Transactions", value: String(payments.length) },
      {
        label: "Paid Transactions",
        value: String(
          payments.filter((payment) => payment.status === "Paid").length
        ),
      },
      { label: "Collected", value: formatCurrency(paid) },
      { label: "Outstanding", value: formatCurrency(pending) },
      { label: "Cemetery", value: cemeteryLabel },
      { label: "Month", value: monthLabel },
    ],
    breakdown: statusCounts,
    table: {
      columns: [
        "Receipt",
        "Client",
        "Plot",
        "Date",
        "Status",
        "Method",
        "Amount",
      ],
      rows: payments.map((payment) => [
        payment.receiptNumber,
        payment.clientName,
        payment.plotNumber,
        payment.date,
        payment.status,
        payment.method,
        formatCurrency(payment.amount),
      ]),
    },
  }
}

const PLOT_STATUSES = PLOT_STATUS_ORDER.map((label) => ({
  label,
  color: plotStatusColor[label],
}))

function buildPlotAvailabilityReport(
  plots: Plot[],
  cemeteries: { id: string; name: string }[],
  cemeteryId: string
): Report {
  const rows = cemeteries
    .filter(
      (cemetery) =>
        cemeteryId === "All Cemeteries" || cemetery.id === cemeteryId
    )
    .map((cemetery) => {
      const cemeteryPlots = plots.filter(
        (plot) => plot.cemeteryId === cemetery.id
      )
      const counts = Object.fromEntries(
        PLOT_STATUSES.map(({ label }) => [
          label,
          cemeteryPlots.filter((plot) => plot.status === label).length,
        ])
      ) as Record<(typeof PLOT_STATUSES)[number]["label"], number>
      const occupied = counts.Occupied + counts.Reserved
      return {
        cemetery,
        plots: cemeteryPlots,
        counts,
        occupancy: Math.round((occupied / (cemeteryPlots.length || 1)) * 100),
        availability: Math.round(
          (counts.Available / (cemeteryPlots.length || 1)) * 100
        ),
      }
    })
  const scopedPlots = rows.flatMap((row) => row.plots)
  const totalAvailable = scopedPlots.filter(
    (plot) => plot.status === "Available"
  ).length
  const totalReserved = scopedPlots.filter(
    (plot) => plot.status === "Reserved"
  ).length
  const totalOccupied = scopedPlots.filter(
    (plot) => plot.status === "Occupied"
  ).length
  const totalOccupancy = Math.round(
    ((totalOccupied + totalReserved) / (scopedPlots.length || 1)) * 100
  )

  return {
    type: "Plot Occupancy",
    summary: [
      { label: "Cemeteries", value: String(rows.length) },
      { label: "Total plots", value: String(scopedPlots.length) },
      { label: "Available", value: String(totalAvailable) },
      { label: "Reserved", value: String(totalReserved) },
      { label: "Occupied", value: String(totalOccupied) },
      { label: "Occupancy rate", value: `${totalOccupancy}%` },
    ],
    breakdown: PLOT_STATUSES.map(({ label }) => ({
      label,
      value: `${scopedPlots.filter((plot) => plot.status === label).length} · ${Math.round((scopedPlots.filter((plot) => plot.status === label).length / (scopedPlots.length || 1)) * 100)}%`,
    })),
    table: {
      columns: [
        "Cemetery",
        "Total plots",
        "Available",
        "Reserved",
        "Occupied",
        "Waiting",
        "Unavailable",
        "Availability",
        "Occupancy",
      ],
      rows: rows.map((row) => [
        row.cemetery.name,
        row.plots.length,
        row.counts.Available,
        row.counts.Reserved,
        row.counts.Occupied,
        row.counts["Waiting for Checking"],
        row.counts.Unavailable,
        `${row.availability}%`,
        `${row.occupancy}%`,
      ]),
    },
  }
}

function CemeteryPlotAnalytics({
  cemeteries,
  plots,
}: {
  cemeteries: { id: string; name: string }[]
  plots: Plot[]
}) {
  const data = cemeteries.map((cemetery) => {
    const cemeteryPlots = plots.filter(
      (plot) => plot.cemeteryId === cemetery.id
    )
    const counts = PLOT_STATUSES.map(({ label }) => ({
      label,
      count: cemeteryPlots.filter((plot) => plot.status === label).length,
    }))
    const occupied =
      counts.find((item) => item.label === "Occupied")!.count +
      counts.find((item) => item.label === "Reserved")!.count
    return {
      name: cemetery.name,
      total: cemeteryPlots.length,
      counts,
      occupancy: Math.round((occupied / (cemeteryPlots.length || 1)) * 100),
      availability: Math.round(
        ((counts.find((item) => item.label === "Available")?.count ?? 0) /
          (cemeteryPlots.length || 1)) *
          100
      ),
    }
  })

  return (
    <>
      <Card title="Plot Availability by Cemetery">
        <div className="space-y-4">
          {data.map((item) => (
            <div key={item.name}>
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-deep">
                  {item.name}
                </span>
                <span className="shrink-0 text-deep/70 tabular-nums">
                  {item.total} plots ·{" "}
                  <strong className="text-navy">{item.availability}%</strong>{" "}
                  available
                </span>
              </div>
              <SegmentedBar
                parts={item.counts.map((status) => ({
                  label: status.label,
                  value: status.count,
                  color: plotStatusColor[status.label],
                }))}
                unit="plots"
                ariaLabel={`${item.name} plots by status`}
              />
            </div>
          ))}
          {data.length === 0 && <ChartEmpty />}
        </div>
        <div className="mt-auto border-t border-deep/10 pt-3">
          <PartsLegend
            parts={PLOT_STATUSES.map((status) => ({
              label: status.label,
              value: 0,
              color: status.color,
            }))}
          />
        </div>
      </Card>

      <Card title="Occupancy Rate by Cemetery">
        <div className="space-y-4">
          {data.map((item, i) => (
            <div key={item.name}>
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium text-deep">
                  {item.name}
                </span>
                <span className="shrink-0 text-deep/70 tabular-nums">
                  <strong className="text-navy">{item.occupancy}%</strong> ·{" "}
                  {item.total} plots
                </span>
              </div>
              <div
                className="h-2.5 overflow-hidden rounded-full"
                style={{ background: chartTrack }}
                role="img"
                aria-label={`${item.name}: ${item.occupancy}% occupied or reserved`}
              >
                <motion.div
                  className="h-full rounded-full"
                  style={{
                    background: `linear-gradient(90deg, ${chartAccent}, ${chartDeep})`,
                  }}
                  initial={{ width: 0 }}
                  animate={{ width: `${item.occupancy}%` }}
                  transition={{
                    duration: 0.65,
                    delay: i * 0.06,
                    ease: EASE_OUT,
                  }}
                />
              </div>
            </div>
          ))}
          {data.length === 0 && <ChartEmpty />}
        </div>
        <p className="mt-auto border-t border-deep/10 pt-3 text-[11px] text-deep/70">
          Occupancy includes reserved and occupied plots.
        </p>
      </Card>
    </>
  )
}

export function ReportsPage() {
  const { agreements, cemeteries, clients, payments, plots, reservations } =
    useData()

  const [reportKind, setReportKind] = useState<"Payments" | "Plot Occupancy">(
    "Payments"
  )
  const [cemetery, setCemetery] = useState("All Cemeteries")
  const [month, setMonth] = useState("All Months")
  const [appliedCemetery, setAppliedCemetery] = useState("All Cemeteries")
  const [appliedMonth, setAppliedMonth] = useState("All Months")
  const [preview, setPreview] = useState<Report | null>(null)
  const [generating, setGenerating] = useState(false)
  const [generationError, setGenerationError] = useState<string | null>(null)

  const monthOptions = [
    ...new Set(payments.map((p) => p.date.slice(0, 7))),
  ].sort()
  const filteredPayments = payments.filter(
    (p) =>
      (appliedCemetery === "All Cemeteries" ||
        p.cemeteryId === appliedCemetery) &&
      (appliedMonth === "All Months" || p.date.startsWith(appliedMonth))
  )
  const revenueByPeriod = {
    Weekly: groupRevenue(filteredPayments, "week"),
    Monthly: groupRevenue(filteredPayments, "month"),
  }
  const filteredPlots =
    appliedCemetery === "All Cemeteries"
      ? plots
      : plots.filter((p) => p.cemeteryId === appliedCemetery)
  const filteredReservations =
    appliedCemetery === "All Cemeteries"
      ? reservations
      : reservations.filter((r) => r.cemeteryId === appliedCemetery)
  const reservationStatus = (
    ["Pending", "Under Verification", "Confirmed", "Cancelled"] as const
  ).map((s) => ({
    status: s,
    count: filteredReservations.filter((r) => r.status === s).length,
  }))

  async function generateReport() {
    setAppliedMonth(month)
    setAppliedCemetery(cemetery)
    setGenerationError(null)

    const cemeteryLabel =
      cemetery === "All Cemeteries"
        ? cemetery
        : (cemeteries.find((item) => item.id === cemetery)?.name ?? cemetery)
    const monthLabel =
      month === "All Months"
        ? month
        : new Date(`${month}-01`).toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
          })
    const report =
      reportKind === "Plot Occupancy"
        ? buildPlotAvailabilityReport(plots, cemeteries, cemetery)
        : buildFilteredPaymentsReport(
            payments.filter(
              (payment) =>
                (cemetery === "All Cemeteries" ||
                  payment.cemeteryId === cemetery) &&
                (month === "All Months" || payment.date.startsWith(month))
            ),
            cemeteryLabel,
            monthLabel
          )
    setPreview(report)
    setGenerating(true)

    try {
      insertReport(
        await createReport({
          type: report.type,
          name: `${report.type} Report${cemetery !== "All Cemeteries" ? ` - ${cemeteryLabel}` : " - All Cemeteries"}${reportKind === "Payments" && month !== "All Months" ? ` - ${monthLabel}` : ""}`,
        })
      )
    } catch (error) {
      setGenerationError(
        `Preview ready, but the report could not be logged: ${
          error instanceof Error ? error.message : String(error)
        }`
      )
    } finally {
      setGenerating(false)
    }
  }

  return (
    <motion.div
      variants={stagger(0.08, 0.03)}
      initial="hidden"
      animate="show"
      className="space-y-4"
    >
      <motion.div
        variants={stagger(0.06, 0.05)}
        className="grid grid-cols-2 gap-3 md:grid-cols-4"
      >
        {(
          [
            {
              label: "Total Clients",
              value: clients.length,
              icon: Users,
              trend: { up: true, text: "5%" },
            },
            {
              label: "Total Reservations",
              value: reservations.length,
              icon: CalendarCheck,
              trend: { up: false, text: "6%" },
            },
            {
              label: "Total Payments",
              value: payments.length,
              icon: CreditCard,
              trend: { up: true, text: "2%" },
            },
            {
              label: "Total Agreements",
              value: agreements.length,
              icon: FileSignature,
              trend: { up: false, text: "3%" },
            },
          ] as const
        ).map(({ label, value, icon, trend }) => (
          <KpiTile
            key={label}
            label={label}
            value={value}
            icon={icon}
            trend={trend}
          />
        ))}
      </motion.div>

      <motion.div variants={fadeUp}>
        <Card title="Generate Report">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Report type"
              value={reportKind}
              onChange={(e) =>
                setReportKind(e.target.value as "Payments" | "Plot Occupancy")
              }
              className="rounded-lg border border-deep/30 bg-cream px-3 py-1.5 text-sm"
            >
              <option value="Payments">Payments</option>
              <option value="Plot Occupancy">
                Plot Occupancy & Availability
              </option>
            </select>
            {reportKind === "Payments" && (
              <select
                aria-label="Payment report month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="rounded-lg border border-deep/30 bg-cream px-3 py-1.5 text-sm"
              >
                <option value="All Months">All Months</option>
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    {new Date(`${m}-01`).toLocaleDateString("en-US", {
                      month: "long",
                      year: "numeric",
                    })}
                  </option>
                ))}
              </select>
            )}
            <select
              aria-label="Cemetery scope"
              value={cemetery}
              onChange={(e) => setCemetery(e.target.value)}
              className="rounded-lg border border-deep/30 bg-cream px-3 py-1.5 text-sm"
            >
              <option value="All Cemeteries">All Cemeteries</option>
              {cemeteries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => void generateReport()}
              disabled={generating}
              className="neu-button px-4 py-1.5 text-sm disabled:opacity-60"
            >
              {generating ? "Generating..." : "Generate"}
            </button>
            <button
              onClick={() => {
                setReportKind("Payments")
                setMonth("All Months")
                setCemetery("All Cemeteries")
                setAppliedMonth("All Months")
                setAppliedCemetery("All Cemeteries")
              }}
              className="neu-button px-4 py-1.5 text-sm"
            >
              Clear Filters
            </button>
          </div>
          {generationError && (
            <p className="mt-2 text-xs text-red-600" role="status">
              {generationError}
            </p>
          )}
        </Card>
      </motion.div>

      <motion.div variants={fadeUp} className="grid gap-4 xl:grid-cols-2">
        {(
          [
            {
              title: "Monthly Revenue",
              data: revenueByPeriod.Monthly,
              type: "area",
            },
            {
              title: "Weekly Revenue",
              data: revenueByPeriod.Weekly,
              type: "bar",
            },
          ] as const
        ).map(({ title, data, type }) => {
          const total = data.reduce((sum, d) => sum + d.amount, 0)
          const last = data[data.length - 1]
          const prev = data[data.length - 2]
          const change =
            last && prev && prev.amount > 0
              ? Math.round(((last.amount - prev.amount) / prev.amount) * 100)
              : null
          return (
            <Card key={title} title={title}>
              <div className="mb-4 flex flex-wrap items-end gap-x-3 gap-y-1">
                <div>
                  <p className="text-[11px] text-deep/80 uppercase">
                    Collected
                  </p>
                  <p className="text-2xl leading-tight font-bold text-navy">
                    {formatCurrency(total)}
                  </p>
                </div>
                {change !== null && last && prev && (
                  <p
                    className={`mb-1 rounded-full px-2 py-0.5 text-xs font-semibold ${change >= 0 ? "bg-teal/15 text-deep" : "bg-red-600/10 text-red-700"}`}
                  >
                    {change >= 0 ? "▲" : "▼"} {Math.abs(change)}%{" "}
                    <span className="font-normal opacity-80">
                      {prev.label} → {last.label}
                    </span>
                  </p>
                )}
              </div>
              {type === "area" ? (
                <TrendChart
                  data={data.map((r) => ({ label: r.label, value: r.amount }))}
                  formatValue={formatCurrency}
                  ariaLabel={`${title} trend`}
                />
              ) : (
                <ColumnChart
                  data={data.map((r) => ({ label: r.label, value: r.amount }))}
                  formatValue={formatCurrency}
                  describe={(d) => `Week of ${d.label}`}
                  ariaLabel={`${title} by week`}
                />
              )}
            </Card>
          )
        })}
      </motion.div>

      <motion.div variants={fadeUp} className="grid gap-4 md:grid-cols-2">
        <Card title="Plot Status Breakdown">
          <PlotOccupancySummary plots={filteredPlots} />
        </Card>

        <Card title="Reservations by Status">
          <p className="mb-3 text-xs text-deep/80">
            <strong className="text-xl text-navy">
              {filteredReservations.length}
            </strong>{" "}
            reservations
          </p>
          <BarList
            rows={reservationStatus.map(({ status, count }) => ({
              label: status,
              value: count,
            }))}
            ariaLabel="Reservations by status"
          />
        </Card>
      </motion.div>

      <motion.div variants={fadeUp} className="grid gap-4 xl:grid-cols-2">
        <CemeteryPlotAnalytics cemeteries={cemeteries} plots={plots} />
      </motion.div>

      {preview && (
        <ReportPreviewModal report={preview} onClose={() => setPreview(null)} />
      )}
    </motion.div>
  )
}
