import { arrayMove } from "@dnd-kit/sortable"

// Write only to the slots shown in this view. Other paths, filters and presets keep their positions.
export function reorderVisible<T extends { id: string }>(all: T[], ids: string[], from: string, to: string) {
  const start = ids.indexOf(from)
  const end = ids.indexOf(to)
  if (start < 0 || end < 0 || start === end) return all
  const visible = new Set(ids)
  const rows = all.filter(row => visible.has(row.id))
  if (rows.length !== ids.length) return all
  const moved = arrayMove(rows, start, end)
  let index = 0
  return all.map(row => (visible.has(row.id) ? moved[index++] : row))
}
