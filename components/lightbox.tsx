'use client';

import { useEffect, useMemo } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

type LightboxItem = {
  id: string;
  originalName: string;
  thumbnailUrl: string | null;
};

/**
 * Drive のサムネイルURLからより高解像度版のURLを推測する。
 * 形式: ...=s220 のような末尾サイズパラメータを書き換える。
 */
function upscaleDriveThumbnail(url: string | null, size = 1600): string | null {
  if (!url) return null;
  // パターン: =s220 / =s400-c など → =s{size}
  const replaced = url.replace(/=s\d+(-[a-z0-9]+)?$/i, `=s${size}`);
  if (replaced !== url) return replaced;
  // パターン: ?sz=w220 などのクエリ
  if (url.includes('sz=')) {
    return url.replace(/sz=[ws]\d+/i, `sz=w${size}`);
  }
  return url;
}

export function Lightbox({
  items,
  currentId,
  onChange,
  onClose,
}: {
  items: LightboxItem[];
  currentId: string;
  onChange: (id: string) => void;
  onClose: () => void;
}) {
  const index = items.findIndex((i) => i.id === currentId);
  const current = index >= 0 ? items[index] : null;
  const hires = useMemo(
    () => upscaleDriveThumbnail(current?.thumbnailUrl ?? null),
    [current]
  );

  const goPrev = () => {
    if (index > 0) onChange(items[index - 1].id);
  };
  const goNext = () => {
    if (index >= 0 && index < items.length - 1) onChange(items[index + 1].id);
  };

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, items.length]);

  if (!current) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center"
      style={{ background: 'rgba(10, 8, 6, 0.97)' }}
      onClick={onClose}
    >
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2 transition-opacity hover:opacity-80 z-10"
        style={{ color: '#f5f0e8' }}
        aria-label="閉じる"
      >
        <X className="w-6 h-6" />
      </button>

      {index > 0 && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          className="absolute left-4 p-3 transition-opacity hover:opacity-80"
          style={{ color: '#f5f0e8', background: 'rgba(26, 22, 17, 0.5)' }}
          aria-label="前の写真"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
      )}

      {index < items.length - 1 && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          className="absolute right-4 p-3 transition-opacity hover:opacity-80"
          style={{ color: '#f5f0e8', background: 'rgba(26, 22, 17, 0.5)' }}
          aria-label="次の写真"
        >
          <ChevronRight className="w-6 h-6" />
        </button>
      )}

      <div
        className="max-w-[90vw] max-h-[90vh] flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        {hires ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={hires}
            alt={current.originalName}
            className="max-w-full max-h-[85vh] object-contain"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="px-12 py-24 text-sm" style={{ color: '#a09080' }}>
            画像のプレビューが取得できません
          </div>
        )}
        <div className="mt-3 text-xs font-mono" style={{ color: '#a09080' }}>
          {current.originalName}
          <span className="ml-3" style={{ color: '#7a6f5f' }}>
            {index + 1} / {items.length}
          </span>
        </div>
      </div>
    </div>
  );
}
