import { useMemo, useState, type SetStateAction } from "react"

/**
 * Pages through `items`, back on page 1 whenever the list changes (a new
 * filter or search). The page is stored with the list it belongs to, so a
 * new list reads as page 1 without an extra render.
 */
export function usePagination<T>(items: T[], pageSize: number) {
  const [state, setState] = useState({ items, page: 1 })
  const page = state.items === items ? state.page : 1

  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  const current = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize]
  )
  const setPage = (next: SetStateAction<number>) =>
    setState({
      items,
      page: typeof next === "function" ? next(page) : next,
    })

  return { page, pageCount, current, setPage }
}
