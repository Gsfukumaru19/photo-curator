'use client';

import { X } from 'lucide-react';

export function ShortcutHelp({ onClose }: { onClose: () => void }) {
  const shortcuts = [
    { key: 'A', desc: '選択中の写真を採用' },
    { key: 'R', desc: '選択中の写真を見送り' },
    { key: 'Esc', desc: '選択を解除' },
    { key: '?', desc: 'このヘルプを表示' },
    { key: 'Shift + クリック', desc: 'チェックボックス間の写真を一括選択' },
    { key: 'ドラッグ', desc: 'グリッドの空白から矩形を描いて一括選択' },
    { key: 'Shift + ドラッグ', desc: '現在の選択に追加（カード上からでもOK）' },
  ];
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(26, 22, 17, 0.85)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md"
        style={{ background: '#221d17', border: '1px solid #3a302a' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="p-6 flex items-center justify-between"
          style={{ borderBottom: '1px solid #3a302a' }}
        >
          <div className="text-base tracking-wider" style={{ color: '#f5f0e8' }}>
            キーボードショートカット
          </div>
          <button onClick={onClose} style={{ color: '#a09080' }}>
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-3">
          {shortcuts.map((s) => (
            <div key={s.key} className="flex items-center justify-between">
              <span className="text-sm" style={{ color: '#a09080' }}>
                {s.desc}
              </span>
              <kbd
                className="px-2.5 py-1 text-xs font-mono"
                style={{
                  background: '#2a241e',
                  color: '#d97757',
                  border: '1px solid #3a302a',
                }}
              >
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
