'use client';

import { useState, useEffect } from 'react';
import { Share2, Copy, Check, X, Trash2 } from 'lucide-react';

type Share = {
  id: string;
  token: string;
  viewerLabel: string | null;
  expiresAt: string | null;
  createdAt: string;
};

export function ShareDialog({
  projectId,
  open,
  onClose,
}: {
  projectId: string;
  open: boolean;
  onClose: () => void;
}) {
  const [shares, setShares] = useState<Share[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [viewerLabel, setViewerLabel] = useState('');
  const [expiresInDays, setExpiresInDays] = useState(30);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/shares`);
      const d = await res.json();
      setShares(d.shares || []);
    } catch {
      /* skip */
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) load();
  }, [open]);

  async function createShare() {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/shares`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          viewerLabel: viewerLabel.trim() || null,
          expiresInDays,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || '作成に失敗しました');
      setViewerLabel('');
      await load();
    } catch (e: any) {
      setError(e?.message || 'エラー');
    } finally {
      setCreating(false);
    }
  }

  async function revoke(id: string) {
    if (!confirm('このシェアを失効させますか？')) return;
    try {
      const res = await fetch(`/api/shares/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || '失効に失敗しました');
      }
      await load();
    } catch (e: any) {
      setError(e?.message || 'エラー');
    }
  }

  function buildUrl(token: string) {
    return `${window.location.origin}/share/${token}`;
  }

  async function copy(token: string) {
    try {
      await navigator.clipboard.writeText(buildUrl(token));
      setCopiedToken(token);
      setTimeout(() => setCopiedToken((cur) => (cur === token ? null : cur)), 2000);
    } catch {
      /* skip */
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(26, 22, 17, 0.85)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto"
        style={{ background: '#221d17', border: '1px solid #3a302a' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="p-5 flex items-center justify-between sticky top-0"
          style={{ borderBottom: '1px solid #3a302a', background: '#221d17' }}
        >
          <div>
            <div className="text-xs tracking-[0.2em] uppercase" style={{ color: '#d97757' }}>
              Share URL
            </div>
            <div className="text-base" style={{ color: '#f5f0e8' }}>
              シェアURLを発行
            </div>
          </div>
          <button onClick={onClose} style={{ color: '#a09080' }}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="space-y-3" style={{ background: '#2a241e', padding: '1rem' }}>
            <div className="text-xs tracking-[0.15em] uppercase" style={{ color: '#a09080' }}>
              新しいシェアURLを作成
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] tracking-wider uppercase mb-1 block" style={{ color: '#7a6f5f' }}>
                  共有相手の表示名（任意）
                </label>
                <input
                  type="text"
                  value={viewerLabel}
                  onChange={(e) => setViewerLabel(e.target.value)}
                  placeholder="例：クライアント、○○社"
                  className="w-full bg-transparent border outline-none px-3 py-2 text-sm"
                  style={{ color: '#f5f0e8', borderColor: '#3a302a' }}
                />
              </div>
              <div>
                <label className="text-[10px] tracking-wider uppercase mb-1 block" style={{ color: '#7a6f5f' }}>
                  有効期限（日数）
                </label>
                <select
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(Number(e.target.value))}
                  className="w-full bg-transparent border outline-none px-3 py-2 text-sm"
                  style={{ color: '#f5f0e8', borderColor: '#3a302a' }}
                >
                  <option value={3} style={{ background: '#221d17' }}>3日</option>
                  <option value={7} style={{ background: '#221d17' }}>7日</option>
                  <option value={30} style={{ background: '#221d17' }}>30日</option>
                  <option value={90} style={{ background: '#221d17' }}>90日</option>
                </select>
              </div>
            </div>
            <button
              onClick={createShare}
              disabled={creating}
              className="w-full py-2 text-xs tracking-[0.15em] uppercase flex items-center justify-center gap-2 disabled:opacity-50"
              style={{ background: '#d97757', color: '#1a1611' }}
            >
              <Share2 className="w-3.5 h-3.5" />
              {creating ? '作成中…' : 'URLを発行する'}
            </button>
            {error && (
              <div className="text-xs px-3 py-2" style={{ background: '#3d1a1a', color: '#d9a09a' }}>
                {error}
              </div>
            )}
          </div>

          <div>
            <div className="text-xs tracking-[0.15em] uppercase mb-3" style={{ color: '#a09080' }}>
              発行済みシェア
            </div>
            {loading ? (
              <div className="text-xs" style={{ color: '#7a6f5f' }}>
                読み込み中…
              </div>
            ) : shares.length === 0 ? (
              <div className="text-xs py-4 text-center" style={{ color: '#7a6f5f' }}>
                まだシェアは発行されていません
              </div>
            ) : (
              <div className="space-y-2">
                {shares.map((s) => {
                  const expired = s.expiresAt ? new Date(s.expiresAt) < new Date() : false;
                  return (
                    <div
                      key={s.id}
                      className="p-3"
                      style={{
                        background: '#2a241e',
                        border: '1px solid #3a302a',
                        opacity: expired ? 0.5 : 1,
                      }}
                    >
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <div className="flex-1 min-w-0">
                          <div className="text-sm" style={{ color: '#f5f0e8' }}>
                            {s.viewerLabel || '(名前なし)'}
                            {expired && (
                              <span className="ml-2 text-[10px]" style={{ color: '#d97a7a' }}>
                                期限切れ
                              </span>
                            )}
                          </div>
                          <div className="text-[10px]" style={{ color: '#7a6f5f' }}>
                            期限: {s.expiresAt ? new Date(s.expiresAt).toLocaleDateString('ja-JP') : '無期限'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => copy(s.token)}
                            className="p-1.5 transition-opacity hover:opacity-80"
                            style={{ color: copiedToken === s.token ? '#6b8e7f' : '#a09080' }}
                            aria-label="URLをコピー"
                          >
                            {copiedToken === s.token ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                          </button>
                          <button
                            onClick={() => revoke(s.id)}
                            className="p-1.5 transition-opacity hover:opacity-80"
                            style={{ color: '#d97a7a' }}
                            aria-label="失効させる"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <div
                        className="text-[11px] font-mono px-2 py-1.5 truncate"
                        style={{ background: '#1a1611', color: '#a09080' }}
                      >
                        {buildUrl(s.token)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
