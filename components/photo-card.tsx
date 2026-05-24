'use client';

import { CheckCircle2, XCircle, Edit3, Check, GripVertical } from 'lucide-react';
import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { DriveThumbnail } from './drive-thumbnail';
import type { Photo } from '@/lib/db/schema';

export function PhotoCard({
  photo,
  isSelected,
  onToggleSelect,
  onDecide,
  onEdit,
  pendingSuggestionCount = 0,
  onOpenSuggestions,
  onOpenLightbox,
}: {
  photo: Photo;
  isSelected: boolean;
  onToggleSelect: (e?: { shiftKey?: boolean; metaKey?: boolean; ctrlKey?: boolean }) => void;
  onDecide: (d: 'adopt' | 'reject') => void;
  onEdit: () => void;
  pendingSuggestionCount?: number;
  onOpenSuggestions?: () => void;
  onOpenLightbox?: () => void;
}) {
  const isAdopted = photo.decision === 'adopt';
  const isRejected = photo.decision === 'reject';
  const confidence = photo.aiConfidence ?? 0;

  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: photo.id,
    data: { photo },
  });

  return (
    <div
      ref={setNodeRef}
      data-photocard-id={photo.id}
      className="relative group transition-all"
      style={{
        background: '#221d17',
        border: `1px solid ${isSelected ? '#d97757' : '#3a302a'}`,
        opacity: isDragging ? 0.3 : isRejected ? 0.45 : 1,
        transform: CSS.Translate.toString(transform),
        zIndex: isDragging ? 50 : 'auto',
      }}
    >
      <div
        className="relative aspect-square overflow-hidden cursor-zoom-in"
        onClick={(e) => {
          // ハンドル/チェックボックス等のクリックは伝播しない設計だが念のため
          if ((e.target as HTMLElement).closest('button')) return;
          onOpenLightbox?.();
        }}
      >
        <DriveThumbnail url={photo.thumbnailUrl} alt={photo.originalName} />
        <div
          className="absolute inset-0 transition-opacity opacity-0 group-hover:opacity-100 pointer-events-none"
          style={{ background: 'rgba(26, 22, 17, 0.4)' }}
        />

        {isAdopted && (
          <div
            className="absolute top-2 left-2 px-2 py-1 flex items-center gap-1"
            style={{ background: '#6b8e7f' }}
          >
            <CheckCircle2 className="w-3 h-3" style={{ color: '#1a1611' }} />
            <span className="text-[10px] tracking-wider uppercase" style={{ color: '#1a1611' }}>
              採用
            </span>
          </div>
        )}
        {isRejected && (
          <div
            className="absolute top-2 left-2 px-2 py-1 flex items-center gap-1"
            style={{ background: '#3a302a' }}
          >
            <XCircle className="w-3 h-3" style={{ color: '#a09080' }} />
            <span className="text-[10px] tracking-wider uppercase" style={{ color: '#a09080' }}>
              見送り
            </span>
          </div>
        )}

        {confidence > 0 && confidence < 0.7 && (
          <div
            className="absolute top-2 right-2 px-1.5 py-0.5"
            style={{ background: 'rgba(217, 119, 87, 0.9)' }}
          >
            <span className="text-[9px] tracking-wider" style={{ color: '#1a1611' }}>
              要確認
            </span>
          </div>
        )}

        {pendingSuggestionCount > 0 && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenSuggestions?.();
            }}
            className="absolute top-2 right-2 px-2 py-1 flex items-center gap-1 transition-opacity hover:opacity-90"
            style={{ background: '#d9c757', color: '#1a1611', top: confidence > 0 && confidence < 0.7 ? '32px' : '8px' }}
            title="提案あり"
          >
            <span className="text-[10px] tracking-wider uppercase">提案 {pendingSuggestionCount}</span>
          </button>
        )}

        {/* ドラッグハンドル：左上にホバー時のみ表示 */}
        <button
          ref={undefined}
          {...listeners}
          {...attributes}
          className="absolute bottom-2 left-2 w-6 h-6 flex items-center justify-center transition-opacity opacity-0 group-hover:opacity-100 cursor-grab active:cursor-grabbing"
          style={{
            background: 'rgba(26, 22, 17, 0.85)',
            border: '1.5px solid #a09080',
            touchAction: 'none',
          }}
          aria-label="カテゴリを変更（ドラッグ）"
          onClick={(e) => e.preventDefault()}
        >
          <GripVertical className="w-3 h-3" style={{ color: '#a09080' }} />
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect({
              shiftKey: e.shiftKey,
              metaKey: e.metaKey,
              ctrlKey: e.ctrlKey,
            });
          }}
          className="absolute bottom-2 right-2 w-6 h-6 flex items-center justify-center transition-all"
          style={{
            background: isSelected ? '#d97757' : 'rgba(26, 22, 17, 0.7)',
            border: `1.5px solid ${isSelected ? '#d97757' : '#a09080'}`,
          }}
          title="Shift+クリックで範囲選択 / グリッドの空白をドラッグで矩形選択"
        >
          {isSelected && <Check className="w-3.5 h-3.5" style={{ color: '#1a1611' }} />}
        </button>
      </div>

      <div className="p-2.5">
        <div className="text-[10px] font-mono mb-1.5 truncate" style={{ color: '#7a6f5f' }}>
          {photo.originalName}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => onDecide('adopt')}
            className="flex-1 py-1.5 text-[10px] tracking-wider transition-all flex items-center justify-center gap-1"
            style={{
              background: isAdopted ? '#6b8e7f' : 'transparent',
              color: isAdopted ? '#1a1611' : '#6b8e7f',
              border: `1px solid ${isAdopted ? '#6b8e7f' : '#3a302a'}`,
            }}
          >
            <CheckCircle2 className="w-3 h-3" />
            採用
          </button>
          <button
            onClick={() => onDecide('reject')}
            className="flex-1 py-1.5 text-[10px] tracking-wider transition-all flex items-center justify-center gap-1"
            style={{
              background: isRejected ? '#3a302a' : 'transparent',
              color: '#a09080',
              border: '1px solid #3a302a',
            }}
          >
            <XCircle className="w-3 h-3" />
            見送り
          </button>
          <button
            onClick={onEdit}
            className="py-1.5 px-2 transition-all"
            style={{ color: '#a09080', border: '1px solid #3a302a' }}
          >
            <Edit3 className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
