import { Banknote, CalendarCheck, CheckCircle, Clock, Home } from "lucide-react"
import { useMemo } from "react"
import { motion } from "motion/react"
import { KpiTile } from "@/components/ui/kpi-tile"
import { formatCurrency } from "@/lib/format"
import { stagger } from "@/lib/motion"
import type { Plot } from "@/types/domain"

/** KPI strip for the selected cemetery (counts + held-plot revenue). */
export function MapKpis({ plots }: { plots: Plot[] }) {
  const stats = useMemo(() => {
    const count = (s: Plot["status"]) =>
      plots.filter((p) => p.status === s).length
    return {
      available: count("Available"),
      reserved: count("Reserved"),
      occupied: count("Occupied"),
      pending: count("Waiting for Checking"),
      revenue: plots
        .filter((p) => p.status === "Occupied" || p.status === "Reserved")
        .reduce((sum, p) => sum + p.price, 0),
    }
  }, [plots])

  const tiles = [
    {
      label: "Available Plots",
      value: stats.available,
      icon: CheckCircle,
      trend: { up: false, text: "6%" },
    },
    {
      label: "Reserved Plots",
      value: stats.reserved,
      icon: CalendarCheck,
      trend: { up: true, text: "2%" },
    },
    {
      label: "Occupied Plots",
      value: stats.occupied,
      icon: Home,
      trend: { up: false, text: "3%" },
    },
    {
      label: "Plots to Verify",
      value: stats.pending,
      icon: Clock,
      trend: { up: true, text: "4%" },
    },
    {
      label: "Total Revenue",
      value: formatCurrency(stats.revenue),
      icon: Banknote,
      trend: { up: true, text: "5%" },
    },
  ]

  return (
    <motion.div
      variants={stagger(0.06, 0.05)}
      className="grid grid-cols-2 gap-3 md:grid-cols-5"
    >
      {tiles.map(({ label, value, icon, trend }) => (
        <KpiTile
          key={label}
          label={label}
          value={value}
          icon={icon}
          trend={trend}
        />
      ))}
    </motion.div>
  )
}
