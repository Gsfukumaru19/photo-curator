'use client';

import { AlertTriangle, X } from 'lucide-react';
import type { CostEstimate } from '@/lib/utils/cost';
import { formatJpy, formatUsd, USD_TO_JPY } from '@/lib/utils/cost';

/**
 * API実行前にコスト試算を提示してユーザの承認を得るダイアログ。
 * onApprove が呼ばれた時点で実行を開始する設計。
 */
export function CostApprovalDialog({
  open,
  title,
  description,
  estimate,
  approveLabel = '承認して実行',
  onApprove,
  onCancel,
}: {
  open: boolean;
  title: string;
  description?: string;
  estimate: CostEstimate;
  approveLabel?: string;
  onApprove: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center px-4"
      style={{ background: 'rgba(26, 22, 17, 0.85)' }}
      onClick={onCancel}
    >
      <div
        className="w-full max-w-lg"
        style={{ background: '#221d17', border: '1px solid #3a302a' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="p-6 flex items-center justify-between"
          style={{ borderBottom: '1px solid #3a302a' }}
        >
          <div>
            <div
              className="text-xs tracking-[0.3em] uppercase mb-1"
              style={{ color: '#d97757' }}
            >
              Cost Estimate
            </div>
            <div className="text-lg" style={{ color: '#f5f0e8' }}>
              {title}
            </div>
          </div>
          <button onClick={onCancel} style={{ color: '#a09080' }} aria-label="閉じる">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {description && (
            <p className="text-xs leading-relaxed" style={{ color: '#a09080' }}>
              {description}
            </p>
          )}

          <div
            className="divide-y"
            style={{ borderTop: '1px solid #3a302a', borderBottom: '1px solid #3a302a' }}
          >
            {estimate.items.map((item, i) => (
              <div
                key={i}
                className="py-3 flex items-start justify-between gap-4"
                style={{ borderColor: '#3a302a' }}
              >
                <div className="flex-1 min-w-0">
                  <div className="text-xs" style={{ color: '#f5f0e8' }}>
                    {item.label}
                  </div>
                  {item.detail && (
                    <div
                      className="text-[10px] mt-0.5 leading-relaxed"
                      style={{ color: '#7a6f5f' }}
                    >
                      {item.detail}
                    </div>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-mono" style={{ color: '#f5f0e8' }}>
                    {formatJpy(item.jpy)}
                  </div>
                  <div className="text-[10px] font-mono" style={{ color: '#7a6f5f' }}>
                    {formatUsd(item.usd)}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-baseline justify-between">
            <div className="text-xs tracking-[0.2em] uppercase" style={{ color: '#a09080' }}>
              合計（概算）
            </div>
            <div className="text-right">
              <div
                className="text-2xl font-light font-mono"
                style={{ color: '#d97757' }}
              >
                {formatJpy(estimate.totalJpy)}
              </div>
              <div className="text-[10px] font-mono" style={{ color: '#7a6f5f' }}>
                {formatUsd(estimate.totalUsd)} ・ 為替 1 USD ≒ {USD_TO_JPY} JPY
              </div>
            </div>
          </div>

          <div
            className="text-[10px] leading-relaxed p-3 flex gap-2"
            style={{ background: '#2a241e', color: '#a09080' }}
          >
            <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" style={{ color: '#d97757' }} />
            <div>
              金額はトークン数とインフラ転送量から計算した概算です。
              実際の請求額は画像の複雑さ・為替・キャッシュ状況により上下します。
            </div>
          </div>
        </div>

        <div
          className="p-6 flex items-center justify-end gap-3"
          style={{ borderTop: '1px solid #3a302a' }}
        >
          <button
            onClick={onCancel}
            className="px-4 py-2 text-xs tracking-[0.15em] uppercase"
            style={{ color: '#a09080' }}
          >
            キャンセル
          </button>
          <button
            onClick={onApprove}
            className="px-6 py-2 text-xs tracking-[0.15em] uppercase"
            style={{ background: '#d97757', color: '#1a1611' }}
          >
            {approveLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
