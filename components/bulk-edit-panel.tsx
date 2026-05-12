'use client';

import { useState, useMemo } from 'react';
import { X, Check } from 'lucide-react';
import { CATEGORIES } from '@/lib/categories';

const TAG_PLACEHOLDER: Record<string, string> = {
  dish: '例：黒 東京麻婆豆腐',
  drink: '例：ハイボール',
  interior: '例：エントランス / 個室',
  exterior: '例：看板 / ファサード',
  other: '例：メニュー表 / スタッフ',
};

/**
 * 選択した複数枚を横断して一括変更するパネル。
 * カテゴリのみ変更 / タグのみ変更 / 両方変更 のいずれにも対応。
 * 「変更しない」を選んだ項目はその写真の元の値が維持される。
 */
export function BulkEditPanel({
  count,
  tagsByCategory,
  onApply,
  onClose,
}: {
  count: number;
  tagsByCategory: Record<string, string[]>;
  onApply: (updates: { finalCategory?: string; finalTag?: string }) => void;
  onClose: () => void;
}) {
  // null = 変更しない、 string = その値で上書き
  const [category, setCategory] = useState<string | null>(null);
  const [tag, setTag] = useState<string>('');
  const [tagEnabled, setTagEnabled] = useState(false);

  const tagSuggestions = useMemo(() => {
    if (!category) {
      // カテゴリ未選択時は全カテゴリのタグを候補に
      const all = new Set<string>();
      Object.values(tagsByCategory).forEach((list) =>
        list.forEach((t) => t && all.add(t))
      );
      return Array.from(all).sort().slice(0, 12);
    }
    return (tagsByCategory[category] || []).slice(0, 12);
  }, [tagsByCategory, category]);

  const canApply = !!category || tagEnabled;

  function handleApply() {
    const updates: { finalCategory?: string; finalTag?: string } = {};
    if (category) updates.finalCategory = category;
    if (tagEnabled) updates.finalTag = tag;
    if (Object.keys(updates).length === 0) return;
    onApply(updates);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(26, 22, 17, 0.85)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg"
        style={{ background: '#221d17', border: '1px solid #3a302a' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="p-5 flex items-center justify-between"
          style={{ borderBottom: '1px solid #3a302a' }}
        >
          <div>
            <div className="text-xs tracking-[0.2em] uppercase" style={{ color: '#d97757' }}>
              Bulk Edit
            </div>
            <div className="text-base" style={{ color: '#f5f0e8' }}>
              選択中の {count} 枚を一括変更
            </div>
          </div>
          <button onClick={onClose} style={{ color: '#a09080' }}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs tracking-[0.2em] uppercase" style={{ color: '#a09080' }}>
                カテゴリ
              </label>
              {category !== null && (
                <button
                  onClick={() => setCategory(null)}
                  className="text-[10px] underline"
                  style={{ color: '#7a6f5f' }}
                >
                  変更しない
                </button>
              )}
            </div>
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
            {category === null && (
              <div className="text-[10px] mt-2" style={{ color: '#7a6f5f' }}>
                ※ カテゴリは変更されず、各写真の元のカテゴリが維持されます
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs tracking-[0.2em] uppercase" style={{ color: '#a09080' }}>
                タグ
              </label>
              <label
                className="text-[10px] flex items-center gap-1.5 cursor-pointer"
                style={{ color: tagEnabled ? '#d97757' : '#7a6f5f' }}
              >
                <input
                  type="checkbox"
                  checked={tagEnabled}
                  onChange={(e) => setTagEnabled(e.target.checked)}
                />
                タグも変更する
              </label>
            </div>
            <input
              type="text"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              disabled={!tagEnabled}
              placeholder={TAG_PLACEHOLDER[category || 'dish'] || 'タグ名'}
              className="w-full bg-transparent border-b-2 outline-none py-2 text-base disabled:opacity-40"
              style={{ color: '#f5f0e8', borderColor: tagEnabled ? '#d97757' : '#3a302a' }}
            />
            {tagEnabled && tagSuggestions.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap mt-2">
                <span className="text-[10px]" style={{ color: '#7a6f5f' }}>
                  候補:
                </span>
                {tagSuggestions.map((t) => (
                  <button
                    key={t}
                    onClick={() => setTag(t)}
                    className="px-2 py-0.5 text-[10px] transition-opacity hover:opacity-80"
                    style={{ color: '#a09080', border: '1px solid #3a302a' }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
            {tagEnabled && tag === '' && (
              <div className="text-[10px] mt-2" style={{ color: '#d97a7a' }}>
                ※ 空文字で確定するとタグなしになります
              </div>
            )}
          </div>
        </div>

        <div
          className="p-5 flex items-center justify-end gap-3"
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
            onClick={handleApply}
            disabled={!canApply}
            className="px-6 py-2 text-xs tracking-[0.15em] uppercase flex items-center gap-2 disabled:opacity-40"
            style={{ background: '#d97757', color: '#1a1611' }}
          >
            <Check className="w-3.5 h-3.5" />
            {count} 枚に適用
          </button>
        </div>
      </div>
    </div>
  );
}
