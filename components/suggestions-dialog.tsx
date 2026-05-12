'use client';

import { useState, useEffect } from 'react';
import { Inbox, X, Check, Slash, CheckCircle2, XCircle } from 'lucide-react';
import type { Photo } from '@/lib/db/schema';
import { DriveThumbnail } from './drive-thumbnail';

export type Suggestion = {
  id: string;
  photoId: string;
  suggestedByName: string;
  suggestedDecision: 'adopt' | 'reject';
  comment: string | null;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  reviewedAt: string | null;
  shareLabel: string | null;
};

export function SuggestionsDialog({
  projectId,
  photos,
  open,
  onClose,
  onChanged,
}: {
  projectId: string;
  photos: Photo[];
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [list, setList] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/suggestions`);
      const d = await res.json();
      setList(d.suggestions || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) load();
  }, [open]);

  async function review(id: string, action: 'accept' | 'reject') {
    setBusyId(id);
    try {
      const res = await fetch(`/api/suggestions/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        await load();
        onChanged();
      }
    } finally {
      setBusyId(null);
    }
  }

  if (!open) return null;

  const pending = list.filter((s) => s.status === 'pending');
  const reviewed = list.filter((s) => s.status !== 'pending');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(26, 22, 17, 0.85)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] flex flex-col"
        style={{ background: '#221d17', border: '1px solid #3a302a' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="p-5 flex items-center justify-between flex-shrink-0"
          style={{ borderBottom: '1px solid #3a302a' }}
        >
          <div className="flex items-center gap-3">
            <Inbox className="w-5 h-5" style={{ color: '#d97757' }} />
            <div>
              <div className="text-xs tracking-[0.2em] uppercase" style={{ color: '#d97757' }}>
                Suggestions Inbox
              </div>
              <div className="text-base" style={{ color: '#f5f0e8' }}>
                共有先からの提案 {pending.length > 0 && <span style={{ color: '#d9c757' }}>({pending.length}件 未対応)</span>}
              </div>
            </div>
          </div>
          <button onClick={onClose} style={{ color: '#a09080' }}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          {loading && (
            <div className="text-xs text-center py-8" style={{ color: '#7a6f5f' }}>
              読み込み中…
            </div>
          )}
          {!loading && list.length === 0 && (
            <div className="text-center py-12" style={{ color: '#7a6f5f' }}>
              <div className="text-sm mb-1">まだ提案はありません</div>
              <div className="text-xs">シェアURLを発行して、共有先からの提案を待ちましょう</div>
            </div>
          )}

          {pending.length > 0 && (
            <div>
              <div className="text-xs tracking-[0.15em] uppercase mb-3" style={{ color: '#d9c757' }}>
                未対応 ({pending.length})
              </div>
              <div className="space-y-3">
                {pending.map((s) => (
                  <SuggestionCard
                    key={s.id}
                    s={s}
                    photo={photos.find((p) => p.id === s.photoId)}
                    busy={busyId === s.id}
                    onAccept={() => review(s.id, 'accept')}
                    onReject={() => review(s.id, 'reject')}
                  />
                ))}
              </div>
            </div>
          )}

          {reviewed.length > 0 && (
            <div>
              <div className="text-xs tracking-[0.15em] uppercase mb-3" style={{ color: '#7a6f5f' }}>
                対応済み ({reviewed.length})
              </div>
              <div className="space-y-3">
                {reviewed.map((s) => (
                  <SuggestionCard
                    key={s.id}
                    s={s}
                    photo={photos.find((p) => p.id === s.photoId)}
                    busy={false}
                    reviewed
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SuggestionCard({
  s,
  photo,
  busy,
  reviewed,
  onAccept,
  onReject,
}: {
  s: Suggestion;
  photo?: Photo;
  busy: boolean;
  reviewed?: boolean;
  onAccept?: () => void;
  onReject?: () => void;
}) {
  const decisionLabel = s.suggestedDecision === 'adopt' ? '採用' : '見送り';
  const decisionColor = s.suggestedDecision === 'adopt' ? '#6b8e7f' : '#a09080';
  return (
    <div
      className="flex gap-3 p-3"
      style={{ background: '#2a241e', border: '1px solid #3a302a' }}
    >
      <div className="w-20 h-20 flex-shrink-0 overflow-hidden">
        <DriveThumbnail url={photo?.thumbnailUrl} alt={photo?.originalName || ''} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 mb-1 flex-wrap">
          <span className="text-sm" style={{ color: '#f5f0e8' }}>
            {s.suggestedByName}
          </span>
          {s.shareLabel && (
            <span className="text-[10px]" style={{ color: '#7a6f5f' }}>
              ({s.shareLabel})
            </span>
          )}
          <span className="text-[10px]" style={{ color: '#7a6f5f' }}>
            {new Date(s.createdAt).toLocaleString('ja-JP')}
          </span>
        </div>
        <div className="text-xs mb-1" style={{ color: '#a09080' }}>
          提案：
          <span className="ml-1" style={{ color: decisionColor }}>
            {decisionLabel}
          </span>
        </div>
        {s.comment && (
          <div className="text-xs mb-2 px-2 py-1.5" style={{ background: '#1a1611', color: '#a09080' }}>
            {s.comment}
          </div>
        )}
        <div className="text-[10px] font-mono mb-2 truncate" style={{ color: '#7a6f5f' }}>
          {photo?.originalName || '(写真情報なし)'}
        </div>
        {!reviewed && onAccept && onReject && (
          <div className="flex items-center gap-2">
            <button
              onClick={onAccept}
              disabled={busy}
              className="px-3 py-1.5 text-[10px] tracking-wider flex items-center gap-1 disabled:opacity-40"
              style={{ background: '#6b8e7f', color: '#1a1611' }}
            >
              <Check className="w-3 h-3" />
              提案を採用
            </button>
            <button
              onClick={onReject}
              disabled={busy}
              className="px-3 py-1.5 text-[10px] tracking-wider flex items-center gap-1 disabled:opacity-40"
              style={{ color: '#a09080', border: '1px solid #3a302a' }}
            >
              <Slash className="w-3 h-3" />
              提案を却下
            </button>
          </div>
        )}
        {reviewed && (
          <div className="text-[10px] flex items-center gap-1.5" style={{ color: s.status === 'accepted' ? '#6b8e7f' : '#7a6f5f' }}>
            {s.status === 'accepted' ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
            {s.status === 'accepted' ? '提案を採用しました' : '提案を却下しました'}
          </div>
        )}
      </div>
    </div>
  );
}
