import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core"
import { SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { IconGripVertical } from "@tabler/icons-react"
import { useMemo, type ReactNode } from "react"

import { t } from "@/i18n"

import "./reorder.css"

export function ReorderList({
  entries,
  onMove,
  children,
}: {
  entries: { id: string; isDefault?: boolean }[]
  onMove: (ids: string[], from: string, to: string) => void
  children: ReactNode
}) {
  const ids = useMemo(() => entries.filter(entry => !entry.isDefault).map(entry => entry.id), [entries])
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (over && active.id !== over.id) onMove(ids, String(active.id), String(over.id))
      }}
    >
      <SortableContext items={ids}>{children}</SortableContext>
    </DndContext>
  )
}

export function ReorderRow({
  id,
  label,
  className,
  children,
  disabled = false,
}: {
  id: string
  label: string
  className: string
  children: (handle: ReactNode) => ReactNode
  disabled?: boolean
}) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging, items } =
    useSortable({ id, disabled: { draggable: disabled, droppable: disabled } })
  const style = useMemo(() => ({ transform: CSS.Translate.toString(transform), transition }), [transform, transition])
  const title = t("ui.app.dragToReorder", { name: label })
  const handle = !disabled && items.length > 1 && (
    <button
      type="button"
      ref={setActivatorNodeRef}
      className="reorder-handle"
      {...attributes}
      {...listeners}
      title={title}
      aria-label={title}
    >
      <IconGripVertical size="1.25em" aria-hidden />
    </button>
  )
  return (
    <div ref={setNodeRef} className={className} data-dragging={isDragging || undefined} style={style}>
      {children(handle)}
    </div>
  )
}
