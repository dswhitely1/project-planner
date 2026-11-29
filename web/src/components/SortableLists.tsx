import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Issue } from '@planner/shared';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { diffMove, findContainer, moveItem, type Lists, type MoveResult } from '../lib/dnd';
import { changedIds, measure, playFlip } from '../lib/flip';
import { isRemoteWindow } from '../lib/remote-window';

type Flip = { prev: Lists; next: Lists };

export interface ListContainer {
  id: string;
  header: ReactNode;
  issues: Issue[];
  footer?: ReactNode;
  emptyText?: string;
}

const toLists = (cs: ListContainer[]): Lists =>
  Object.fromEntries(cs.map((c) => [c.id, c.issues.map((i) => i.id)]));

/**
 * Multi-container sortable lists. Local order updates optimistically while
 * dragging; `onMove` persists. When props change (e.g. a refetch after a failed
 * move), local state is reset to the server's order — that is the rollback.
 */
export function SortableLists({
  containers,
  layout,
  renderItem,
  onMove,
}: {
  containers: ListContainer[];
  layout: 'columns' | 'stack';
  renderItem: (issue: Issue, dragging?: boolean) => ReactNode;
  /** Persist the move. If the returned promise rejects, the lists roll back to server order. */
  onMove: (move: MoveResult, issue: Issue) => Promise<unknown> | void;
}) {
  // Keyed by content so parent re-renders with equal data don't clobber optimistic order.
  const signature = JSON.stringify(toLists(containers));
  const serverLists = useMemo(() => JSON.parse(signature) as Lists, [signature]);
  const [local, setLocal] = useState<{ basis: Lists; lists: Lists; flip: Flip | null }>({
    basis: serverLists,
    lists: serverLists,
    flip: null,
  });
  const rootRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const original = useRef<Lists>(serverLists);
  const byId = useMemo(
    () => new Map(containers.flatMap((c) => c.issues).map((i) => [i.id, i])),
    [containers],
  );

  // Adopt new server order when it changes (never mid-drag).
  let lists = local.lists;
  if (local.basis !== serverLists && activeId === null) {
    lists = serverLists;
    // Order changed by someone else (ADR-011): cards glide there after commit.
    const flip = isRemoteWindow() ? { prev: local.lists, next: serverLists } : null;
    setLocal({ basis: serverLists, lists: serverLists, flip });
  }

  // Where each card was after the last commit, to glide from on the next remote change.
  const positions = useRef<ReturnType<typeof measure>>(new Map());
  const played = useRef<Flip | null>(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const flip = local.flip;
    if (flip && played.current !== flip) {
      played.current = flip;
      positions.current = playFlip(root, positions.current, changedIds(flip.prev, flip.next));
    } else if (activeId === null) {
      positions.current = measure(root);
    }
  });
  // Layout can change without a commit here (e.g. the issue panel opening): re-measure.
  const activeIdRef = useRef(activeId);
  useEffect(() => {
    activeIdRef.current = activeId;
  });
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (activeIdRef.current === null) positions.current = measure(root);
    });
    ro.observe(root);
    return () => ro.disconnect();
  }, []);
  const setLists = (next: Lists | ((cur: Lists) => Lists)) =>
    setLocal((st) => ({ ...st, lists: typeof next === 'function' ? next(st.lists) : next }));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragStart = (e: DragStartEvent) => {
    original.current = lists;
    setActiveId(Number(e.active.id));
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const id = Number(active.id);
    setLists((cur) => {
      const from = findContainer(cur, id);
      const to = findContainer(cur, over.id);
      if (!from || !to || from === to) return cur;
      const overIndex =
        typeof over.id === 'string' ? cur[to]!.length : cur[to]!.indexOf(Number(over.id));
      return moveItem(cur, id, to, overIndex < 0 ? cur[to]!.length : overIndex);
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = Number(active.id);
    setActiveId(null);
    if (!over) {
      setLists(original.current);
      return;
    }
    let final = lists;
    const container = findContainer(final, id);
    const overContainer = findContainer(final, over.id);
    if (container && container === overContainer && typeof over.id !== 'string') {
      final = moveItem(final, id, container, final[container]!.indexOf(Number(over.id)));
    }
    setLists(final);
    const move = diffMove(original.current, final, id);
    const issue = byId.get(id);
    if (move && issue) {
      const rollbackTo = original.current;
      Promise.resolve(onMove(move, issue)).catch(() => setLists(rollbackTo));
    }
  };

  const active = activeId !== null ? byId.get(activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        setLists(original.current);
      }}
    >
      <div
        ref={rootRef}
        className={
          layout === 'columns' ? 'flex min-h-0 gap-3 overflow-x-auto pb-2' : 'flex flex-col gap-4'
        }
      >
        {containers.map((c) => (
          <Droppable
            key={c.id}
            container={c}
            ids={lists[c.id] ?? []}
            layout={layout}
            byId={byId}
            renderItem={renderItem}
          />
        ))}
      </div>
      <DragOverlay>{active ? renderItem(active, true) : null}</DragOverlay>
    </DndContext>
  );
}

function Droppable({
  container,
  ids,
  layout,
  byId,
  renderItem,
}: {
  container: ListContainer;
  ids: number[];
  layout: 'columns' | 'stack';
  byId: Map<number, Issue>;
  renderItem: (issue: Issue) => ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: container.id });
  return (
    <section
      aria-label={typeof container.header === 'string' ? container.header : undefined}
      data-container={container.id}
      className={
        layout === 'columns'
          ? 'flex w-72 shrink-0 flex-col rounded-lg bg-slate-100 dark:bg-slate-900'
          : 'rounded-lg border border-slate-200 dark:border-slate-800'
      }
    >
      <div className="px-3 py-2">{container.header}</div>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`flex min-h-12 flex-col ${layout === 'columns' ? 'gap-2 px-2 pb-2' : ''} ${isOver ? 'bg-indigo-50/60 dark:bg-indigo-950/40' : ''}`}
        >
          {ids.map((id) => {
            const issue = byId.get(id);
            return issue ? (
              <SortableItem key={id} id={id}>
                {renderItem(issue)}
              </SortableItem>
            ) : null;
          })}
          {ids.length === 0 && (
            <p className="p-3 text-center text-xs text-slate-400">
              {container.emptyText ?? 'Drop issues here'}
            </p>
          )}
        </div>
      </SortableContext>
      {container.footer}
    </section>
  );
}

function SortableItem({ id, children }: { id: number; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });
  return (
    <div
      ref={setNodeRef}
      data-sortable-id={id}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
      {...attributes}
      {...listeners}
    >
      {children}
    </div>
  );
}
