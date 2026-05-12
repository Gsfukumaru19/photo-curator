'use client';

import { useDroppable } from '@dnd-kit/core';

export function FilterChip({
  label,
  count,
  active,
  onClick,
  accent,
  droppableId,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
  accent?: boolean;
  // 指定すると D&D のドロップ先になる。カテゴリ ID を渡す想定。
  droppableId?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: droppableId ?? 'no-drop',
    disabled: !droppableId,
  });

  const showDropHover = !!droppableId && isOver;

  return (
    <button
      ref={droppableId ? setNodeRef : undefined}
      onClick={onClick}
      className="px-3.5 py-1.5 text-xs tracking-wider transition-all flex items-center gap-2 whitespace-nowrap"
      style={{
        background: showDropHover
          ? '#d97757'
          : active
          ? accent
            ? '#d97757'
            : '#3a302a'
          : 'transparent',
        color: showDropHover
          ? '#1a1611'
          : active
          ? accent
            ? '#1a1611'
            : '#f5f0e8'
          : '#a09080',
        border: `1px solid ${
          showDropHover ? '#d97757' : active ? (accent ? '#d97757' : '#3a302a') : '#2a241e'
        }`,
        transform: showDropHover ? 'scale(1.05)' : undefined,
      }}
    >
      <span>{label}</span>
      <span className="text-[10px] opacity-70">({count})</span>
    </button>
  );
}
