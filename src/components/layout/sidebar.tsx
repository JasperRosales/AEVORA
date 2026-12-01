import { AnimatePresence, motion } from "motion/react"
import {
  BarChart3,
  CalendarCheck,
  CreditCard,
  FileText,
  LayoutDashboard,
  Map,
  PanelLeftClose,
  PanelLeftOpen,
  Users,
} from "lucide-react"
import { useEffect, useState } from "react"
import { EASE_OUT, layoutSpring, stagger, staggerItem } from "@/lib/motion"

export type Page =
  | "Overview"
  | "Cemetery Map"
  | "Reservations"
  | "Clients"
  | "Payments"
  | "Agreements"
  | "Reports"

const pages: { name: Page; icon: typeof Map }[] = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Cemetery Map", icon: Map },
  { name: "Reservations", icon: CalendarCheck },
  { name: "Clients", icon: Users },
  { name: "Payments", icon: CreditCard },
  { name: "Agreements", icon: FileText },
  { name: "Reports", icon: BarChart3 },
]

const STORAGE_KEY = "aevora.sidebar.collapsed"

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1"
  } catch {
    return false
  }
}

const fade = {
  initial: { opacity: 0, x: -6 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -6 },
  transition: { duration: 0.16, ease: EASE_OUT },
}

/**
 * Staff navigation. Collapses to an icon rail (button or Ctrl/⌘+B); the
 * choice is remembered per browser.
 */
export function Sidebar({
  active,
  onNavigate,
  onPrefetch,
}: {
  active: Page
  onNavigate: (page: Page) => void
  /** Warms the page's code chunk before it is clicked (hover/keyboard focus). */
  onPrefetch?: (page: Page) => void
}) {
  const [collapsed, setCollapsed] = useState(readCollapsed)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0")
    } catch {
      // Private mode or blocked storage: the toggle still works this visit.
    }
  }, [collapsed])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault()
        setCollapsed((c) => !c)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose

  return (
    <motion.aside
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, width: collapsed ? 76 : 240 }}
      transition={{ duration: 0.28, ease: EASE_OUT }}
      className="sticky top-0 flex h-screen shrink-0 flex-col overflow-hidden bg-navy p-4 text-cream shadow-xl"
    >
      <div className="mb-8 flex items-center gap-2 px-1">
        <img
          src="/aevora-icon.ico"
          alt="Aevora logo"
          className="h-10 w-10 shrink-0 rounded-lg"
        />
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div {...fade} className="whitespace-nowrap">
              <span className="text-lg font-bold tracking-wide">Aevora</span>
              <p className="text-[10px] text-cream/50">Cemetery System</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <motion.nav
        variants={stagger(0.045, 0.08)}
        initial="hidden"
        animate="show"
        className="flex flex-col gap-1"
      >
        {pages.map(({ name, icon: Icon }) => {
          const isActive = active === name
          return (
            <motion.button
              key={name}
              variants={staggerItem}
              onClick={() => onNavigate(name)}
              onMouseEnter={() => onPrefetch?.(name)}
              onFocus={() => onPrefetch?.(name)}
              whileHover={{ x: collapsed ? 0 : 3 }}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              title={collapsed ? name : undefined}
              aria-label={collapsed ? name : undefined}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex h-10 items-center gap-3 rounded-xl px-3 text-left text-sm transition-colors duration-200 ${
                isActive ? "text-cream" : "text-cream/70 hover:bg-white/5"
              }`}
            >
              {/* Shared pill glides to the newly active entry. */}
              {isActive && (
                <motion.span
                  layoutId="sidebar-active"
                  transition={layoutSpring}
                  className="absolute inset-0 rounded-xl bg-white/10 shadow-[inset_3px_3px_6px_rgba(0,0,0,0.35),inset_-3px_-3px_6px_rgba(255,255,255,0.06)]"
                />
              )}
              <span className="relative z-10 flex items-center gap-3 whitespace-nowrap">
                <motion.span
                  animate={{ scale: isActive ? 1.08 : 1 }}
                  transition={{ duration: 0.22, ease: EASE_OUT }}
                  className="flex shrink-0"
                >
                  <Icon size={18} />
                </motion.span>
                <AnimatePresence initial={false}>
                  {!collapsed && <motion.span {...fade}>{name}</motion.span>}
                </AnimatePresence>
              </span>
            </motion.button>
          )
        })}
      </motion.nav>

      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!collapsed}
        title={`${collapsed ? "Expand" : "Collapse"} sidebar (Ctrl+B)`}
        className="mt-auto flex h-10 items-center gap-3 rounded-xl px-3 text-sm whitespace-nowrap text-cream/60 transition-colors hover:bg-white/5 hover:text-cream"
      >
        <ToggleIcon size={18} className="shrink-0" />
        <AnimatePresence initial={false}>
          {!collapsed && <motion.span {...fade}>Collapse</motion.span>}
        </AnimatePresence>
      </button>
    </motion.aside>
  )
}
