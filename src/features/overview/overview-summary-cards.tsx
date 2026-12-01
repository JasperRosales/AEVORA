import { useState } from "react"
import { motion } from "motion/react"
import { Card } from "@/components/ui/card"
import { SegmentedBar, type Part } from "@/components/ui/charts"
import { formatCurrency } from "@/lib/format"
import {
  AllAgreementsModal,
  AllPaymentsModal,
} from "@/features/overview/overview-record-modals"
import type { Agreement, Payment } from "@/types/domain"

/**
 * Brand tones for status splits, light to dark so neighbours stay distinct
 * (checked for colour-blind separation on cream).
 */
const SPLIT = {
  waiting: "#a9b9c6",
  done: "#4f7894",
  final: "#061633",
  off: "#d6d3c6",
}

/** A thin split bar with each status's count and name under it. */
function StatusSplit({ parts, label }: { parts: Part[]; label: string }) {
  return (
    <div>
      <SegmentedBar parts={parts} ariaLabel={label} />
      <div
        className="mt-2 grid text-center text-[11px]"
        style={{ gridTemplateColumns: `repeat(${parts.length}, 1fr)` }}
      >
        {parts.map((part) => (
          <p
            key={part.label}
            className="flex items-center justify-center gap-1.5"
          >
            <span
              className="size-2 shrink-0 rounded-[2px]"
              style={{ background: part.color }}
            />
            <span className="font-bold text-navy">{part.value}</span>
            <span className="text-deep">{part.label}</span>
          </p>
        ))}
      </div>
    </div>
  )
}

/** Payment totals, status breakdown and remaining balance. */
export function PaymentSummaryCard({ payments }: { payments: Payment[] }) {
  const [showAll, setShowAll] = useState(false)
  const totalCollected = payments
    .filter((p) => p.status === "Paid")
    .reduce((sum, p) => sum + p.amount, 0)
  const remaining = payments
    .filter((p) => p.status !== "Paid")
    .reduce((sum, p) => sum + p.amount, 0)
  const byPayment = (status: Payment["status"]) =>
    payments.filter((p) => p.status === status).length

  return (
    <>
      <Card title="Payment Summary">
        <div className="space-y-3">
          <div className="neu-sm p-3">
            <p className="text-[11px] text-deep uppercase">Amount Collected</p>
            <p className="text-xl font-bold">
              {formatCurrency(totalCollected)}
            </p>
            <p className="text-[11px] text-deep">
              of {payments.length} transactions
            </p>
          </div>
          <StatusSplit
            label="Payments by status"
            parts={[
              { label: "Paid", value: byPayment("Paid"), color: SPLIT.done },
              {
                label: "Pending",
                value: byPayment("Pending"),
                color: SPLIT.waiting,
              },
              {
                label: "Overdue",
                value: byPayment("Overdue"),
                color: SPLIT.final,
              },
            ]}
          />
          <div className="neu-sm flex justify-between px-3 py-2 text-sm">
            <span className="text-deep">Remaining Balance</span>
            <span className="font-bold">{formatCurrency(remaining)}</span>
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <motion.button
            type="button"
            onClick={() => setShowAll(true)}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            className="neu-button px-3 py-1.5 text-xs"
          >
            View All Payments
          </motion.button>
        </div>
      </Card>
      <AllPaymentsModal
        open={showAll}
        onClose={() => setShowAll(false)}
        payments={payments}
      />
    </>
  )
}

/** Agreement totals and status breakdown. */
export function AgreementSummaryCard({
  agreements,
}: {
  agreements: Agreement[]
}) {
  const [showAll, setShowAll] = useState(false)
  const byStatus = (status: Agreement["status"]) =>
    agreements.filter((a) => a.status === status).length

  return (
    <>
      <Card title="Agreement Summary">
        <div className="space-y-3">
          <div className="neu-sm p-3">
            <p className="text-[11px] text-deep uppercase">Total Agreements</p>
            <p className="text-xl font-bold">{agreements.length}</p>
            <p className="text-xs text-deep">
              {byStatus("Active")} out of {agreements.length} agreements are
              active.
            </p>
          </div>
          <StatusSplit
            label="Agreements by status"
            parts={[
              {
                label: "Pending",
                value: byStatus("Pending"),
                color: SPLIT.waiting,
              },
              { label: "Active", value: byStatus("Active"), color: SPLIT.done },
              {
                label: "Completed",
                value: byStatus("Completed"),
                color: SPLIT.final,
              },
              {
                label: "Cancelled",
                value: byStatus("Cancelled"),
                color: SPLIT.off,
              },
            ]}
          />
          <div className="neu-sm flex justify-between px-3 py-2 text-sm">
            <span className="text-deep">Completed Agreements</span>
            <span className="font-bold">{byStatus("Completed")}</span>
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <motion.button
            type="button"
            onClick={() => setShowAll(true)}
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            className="neu-button px-3 py-1.5 text-xs"
          >
            View All Agreements
          </motion.button>
        </div>
      </Card>
      <AllAgreementsModal
        open={showAll}
        onClose={() => setShowAll(false)}
        agreements={agreements}
      />
    </>
  )
}
