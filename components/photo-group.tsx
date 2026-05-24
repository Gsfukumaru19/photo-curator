'use client';

import { useState } from 'react';
import { CheckCircle2, XCircle, Pencil, X, Check } from 'lucide-react';
import { CATEGORIES, getCategory } from '@/lib/categories';
import { PhotoCard } from './photo-card';
import type { Photo } from '@/lib/db/schema';

export type PhotoGroupData = {
  category: string;
  tag: string;
  photos: Photo[];
};

export function PhotoGroup({
  group,
  selectedIds,
  onToggleSelect,
  onDecide,
  onBulkGroup,
  onBulkRename,
  onEdit,
  tagsByCategory,
  pendingByPhoto,
  onOpenSuggestions,
  onOpenLightbox,
}: {
  group: PhotoGroupData;
  selectedIds: Set<string>;
  onToggleSelect: (id: string, modifiers?: { shiftKey?: boolean; metaKey?: boolean; ctrlKey?: boolean }) => void;
  onDecide: (id: string, d: 'adopt' | 'reject') => void;
  onBulkGroup: (categoryId: string, tag: string, decision: 'adopt' | 'reject') => void;
  onBulkRename: (
    categoryId: string,
    tag: string,
    updates: { finalCategory?: string; finalTag?: string }
  ) => void;
  onEdit: (id: string) => void;
  tagsByCategory?: Record<string, string[]>;
  pendingByPhoto?: Map<string, number>;
  onOpenSuggestions?: () => void;
  onOpenLightbox?: (id: string) => void;
}) {
  const category = getCategory(group.category);
  const adoptedCount = group.photos.filter((p) => p.decision === 'adopt').length;
  const rejectedCount = group.photos.filter((p) => p.decision === 'reject').length;

  const [editing, setEditing] = useState(false);
  const [draftCategory, setDraftCategory] = useState(group.category);
  const [draftTag, setDraftTag] = useState(group.tag);

  function startEdit() {
    setDraftCategory(group.category);
    setDraftTag(group.tag);
    setEditing(true);
  }
  function commitEdit() {
    const updates: { finalCategory?: string; finalTag?: string } = {};
    if (draftCategory !== group.category) updates.finalCategory = draftCategory;
    if (draftTag !== group.tag) updates.finalTag = draftTag;
    if (Object.keys(updates).length > 0) {
      onBulkRename(group.category, group.tag, updates);
    }
    setEditing(false);
  }

  // 編集対象カテゴリの既存タグ候補
  const tagSuggestions = tagsByCategory?.[draftCategory] || [];

  return (
    <div>
      <div
        className="flex items-center justify-between mb-4 pb-3 gap-3 flex-wrap"
        style={{ borderBottom: '1px solid #3a302a' }}
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <span className="text-2xl">{category?.emoji}</span>
          <div className="flex-1 min-w-0">
            {!editing ? (
              <>
                <div
                  className="text-xs tracking-[0.2em] uppercase mb-0.5"
                  style={{ color: category?.color }}
                >
                  {category?.label}
                </div>
                <div className="text-xl truncate" style={{ color: '#f5f0e8' }}>
                  {group.tag || <span style={{ color: '#7a6f5f' }}>(タグなし)</span>}
                  <span className="text-sm ml-3" style={{ color: '#7a6f5f' }}>
                    {group.photos.length}枚
                  </span>
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setDraftCategory(cat.id)}
                      className="px-2.5 py-1 text-xs tracking-wider transition-all"
                      style={{
                        background: draftCategory === cat.id ? cat.color : 'transparent',
                        color: draftCategory === cat.id ? '#1a1611' : '#a09080',
                        border: `1px solid ${draftCategory === cat.id ? cat.color : '#3a302a'}`,
                      }}
                    >
                      {cat.emoji} {cat.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draftTag}
                    onChange={(e) => setDraftTag(e.target.value)}
                    placeholder="タグ（例：エントランス、個室、看板…）"
                    className="bg-transparent border-b-2 outline-none py-1 text-sm flex-1"
                    style={{ color: '#f5f0e8', borderColor: '#3a302a' }}
                    autoFocus
                  />
                  <span className="text-[10px]" style={{ color: '#7a6f5f' }}>
                    {group.photos.length}枚を一括変更
                  </span>
                </div>
                {tagSuggestions.length > 0 && (
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-[10px]" style={{ color: '#7a6f5f' }}>
                      候補:
                    </span>
                    {tagSuggestions.slice(0, 8).map((t) => (
                      <button
                        key={t}
                        onMouseDown={() => setDraftTag(t)}
                        className="px-2 py-0.5 text-[10px] transition-opacity hover:opacity-80"
                        style={{ color: '#a09080', border: '1px solid #3a302a' }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {(adoptedCount > 0 || rejectedCount > 0) && !editing && (
            <div className="text-xs mr-2" style={{ color: '#7a6f5f' }}>
              {adoptedCount > 0 && (
                <span style={{ color: '#6b8e7f' }}>採用 {adoptedCount}</span>
              )}
              {adoptedCount > 0 && rejectedCount > 0 && ' / '}
              {rejectedCount > 0 && (
                <span style={{ color: '#7a7a7a' }}>見送り {rejectedCount}</span>
              )}
            </div>
          )}
          {!editing ? (
            <>
              <button
                onClick={startEdit}
                className="px-3 py-1.5 text-xs tracking-wider flex items-center gap-1.5 transition-opacity hover:opacity-80"
                style={{ color: '#d97757', border: '1px solid #3a302a' }}
                title="このグループのカテゴリ/タグを一括変更"
              >
                <Pencil className="w-3 h-3" /> 編集
              </button>
              <button
                onClick={() => onBulkGroup(group.category, group.tag, 'adopt')}
                className="px-3 py-1.5 text-xs tracking-wider flex items-center gap-1.5 transition-opacity hover:opacity-80"
                style={{ color: '#6b8e7f', border: '1px solid #3a302a' }}
              >
                <CheckCircle2 className="w-3 h-3" /> 全て採用
              </button>
              <button
                onClick={() => onBulkGroup(group.category, group.tag, 'reject')}
                className="px-3 py-1.5 text-xs tracking-wider flex items-center gap-1.5 transition-opacity hover:opacity-80"
                style={{ color: '#a09080', border: '1px solid #3a302a' }}
              >
                <XCircle className="w-3 h-3" /> 全て見送り
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setEditing(false)}
                className="px-3 py-1.5 text-xs tracking-wider flex items-center gap-1.5"
                style={{ color: '#a09080', border: '1px solid #3a302a' }}
              >
                <X className="w-3 h-3" /> キャンセル
              </button>
              <button
                onClick={commitEdit}
                className="px-3 py-1.5 text-xs tracking-wider flex items-center gap-1.5"
                style={{ background: '#d97757', color: '#1a1611' }}
              >
                <Check className="w-3 h-3" /> 一括変更
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {[...group.photos]
          .sort((a, b) =>
            a.originalName.localeCompare(b.originalName, 'ja', { numeric: true })
          )
          .map((photo) => (
            <PhotoCard
              key={photo.id}
              photo={photo}
              isSelected={selectedIds.has(photo.id)}
              onToggleSelect={(mods) => onToggleSelect(photo.id, mods)}
              onDecide={(d) => onDecide(photo.id, d)}
              onEdit={() => onEdit(photo.id)}
              pendingSuggestionCount={pendingByPhoto?.get(photo.id) ?? 0}
              onOpenSuggestions={onOpenSuggestions}
              onOpenLightbox={() => onOpenLightbox?.(photo.id)}
            />
          ))}
      </div>
    </div>
  );
}
