'use client';

import { useState, useMemo } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';
import { DriveThumbnail } from './drive-thumbnail';
import type { Photo } from '@/lib/db/schema';

const TAG_PLACEHOLDER: Record<string, string> = {
  dish: '例：黒 東京麻婆豆腐 / マルゲリータ',
  drink: '例：ハイボール / 赤ワイン',
  interior: '例：エントランス / 個室 / カウンター席',
  exterior: '例：看板 / ファサード / 入口',
  other: '例：メニュー表 / スタッフ',
};

export function EditModal({
  photo,
  tagsByCategory,
  onSave,
  onClose,
}: {
  photo: Photo;
  tagsByCategory: Record<string, string[]>;
  onSave: (updates: { finalCategory: string; finalTag: string }) => void;
  onClose: () => void;
}) {
  const [category, setCategory] = useState<string>(
    photo.finalCategory || photo.aiCategory || 'other'
  );
  const [tag, setTag] = useState<string>(photo.finalTag || photo.aiTag || '');
  const [showSuggestions, setShowSuggestions] = useState(false);

  const suggestions = useMemo(() => {
    const list = tagsByCategory[category] || [];
    return list
      .filter((n) => n && n !== tag && (tag === '' || n.includes(tag)))
      .slice(0, 6);
  }, [tagsByCategory, category, tag]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(26, 22, 17, 0.85)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl"
        style={{ background: '#221d17', border: '1px solid #3a302a' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="p-6 flex items-center justify-between"
          style={{ borderBottom: '1px solid #3a302a' }}
        >
          <div>
            <div className="text-xs tracking-[0.2em] uppercase" style={{ color: '#d97757' }}>
              Edit Photo
            </div>
            <div className="text-base font-mono" style={{ color: '#f5f0e8' }}>
              {photo.originalName}
            </div>
          </div>
          <button onClick={onClose} style={{ color: '#a09080' }}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="aspect-video w-full overflow-hidden">
            <DriveThumbnail url={photo.thumbnailUrl} alt={photo.originalName} />
          </div>

          <div>
            <label
              className="text-xs tracking-[0.2em] uppercase mb-3 block"
              style={{ color: '#a09080' }}
            >
              カテゴリ
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className="px-3 py-2 text-xs tracking-wider transition-all"
                  style={{
                    background: category === cat.id ? cat.color : 'transparent',
                    color: category === cat.id ? '#1a1611' : '#a09080',
                    border: `1px solid ${category === cat.id ? cat.color : '#3a302a'}`,
                  }}
                >
                  {cat.emoji} {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <label
              className="text-xs tracking-[0.2em] uppercase mb-3 block"
              style={{ color: '#a09080' }}
            >
              タグ
              <span className="ml-2 normal-case opacity-60">
                （Drive のサブフォルダ名になります）
              </span>
            </label>
            <input
              type="text"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
              placeholder={TAG_PLACEHOLDER[category] || ''}
              className="w-full bg-transparent border-b-2 outline-none py-2 text-base"
              style={{ color: '#f5f0e8', borderColor: '#3a302a', fontFamily: 'inherit' }}
              autoFocus
            />
            {showSuggestions && suggestions.length > 0 && (
              <div
                className="absolute top-full left-0 right-0 mt-1 z-10"
                style={{ background: '#2a241e', border: '1px solid #3a302a' }}
              >
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onMouseDown={() => setTag(s)}
                    className="w-full text-left px-3 py-2 text-sm transition-opacity hover:opacity-80"
                    style={{ color: '#a09080' }}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            {photo.aiConfidence !== null && photo.aiConfidence < 0.7 && (
              <div
                className="text-xs mt-2 flex items-center gap-1.5"
                style={{ color: '#d97757' }}
              >
                <AlertTriangle className="w-3 h-3" />
                AIの推測信頼度が低めです（{Math.round(photo.aiConfidence * 100)}%）
              </div>
            )}
          </div>

          {photo.aiReasoning && (
            <div>
              <label
                className="text-xs tracking-[0.2em] uppercase mb-2 block"
                style={{ color: '#a09080' }}
              >
                AI判断理由
                {photo.aiReasoning.startsWith('[error]') && (
                  <span className="ml-2 normal-case" style={{ color: '#d97757' }}>
                    （エラー）
                  </span>
                )}
              </label>
              <div
                className="text-xs leading-relaxed whitespace-pre-wrap p-3"
                style={{
                  color: photo.aiReasoning.startsWith('[error]') ? '#d97757' : '#a09080',
                  background: '#1a1611',
                  border: '1px solid #3a302a',
                  maxHeight: '120px',
                  overflowY: 'auto',
                }}
              >
                {photo.aiReasoning}
              </div>
            </div>
          )}
        </div>

        <div
          className="p-6 flex items-center justify-end gap-3"
          style={{ borderTop: '1px solid #3a302a' }}
        >
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs tracking-[0.15em] uppercase"
            style={{ color: '#a09080' }}
          >
            キャンセル
          </button>
          <button
            onClick={() =>
              onSave({
                finalCategory: category,
                finalTag: tag,
              })
            }
            className="px-6 py-2 text-xs tracking-[0.15em] uppercase"
            style={{ background: '#d97757', color: '#1a1611' }}
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
}
