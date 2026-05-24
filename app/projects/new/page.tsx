'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, FolderOpen, Sparkles, ImagePlus, X, Wand2, AlertCircle } from 'lucide-react';
import { Header } from '@/components/header';
import { CostApprovalDialog } from '@/components/cost-approval-dialog';
import {
  estimateAnalyzeCost,
  estimateMenuExtractCost,
  type CostEstimate,
} from '@/lib/utils/cost';

export default function NewProjectPage() {
  const router = useRouter();
  const [storeName, setStoreName] = useState('');
  const [folderUrl, setFolderUrl] = useState('');
  const [menuContext, setMenuContext] = useState('');
  const [menuImages, setMenuImages] = useState<File[]>([]);
  const [menuExtracting, setMenuExtracting] = useState(false);
  const [menuExtractError, setMenuExtractError] = useState<string | null>(null);
  const menuFileRef = useRef<HTMLInputElement>(null);
  const [checkInfo, setCheckInfo] = useState<{
    folderName: string;
    imageCount: number;
  } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isCreating, setIsCreating] = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState<{
    done: number;
    total: number;
    status: string;
  } | null>(null);
  const [analyzeError, setAnalyzeError] = useState<{
    message: string;
    projectId?: string;
  } | null>(null);

  // コスト承認ダイアログ：分析開始用 / メニュー抽出用 を分けて持つ
  const [analyzeApproval, setAnalyzeApproval] = useState<{
    open: boolean;
    estimate: CostEstimate;
    photoCount: number;
  } | null>(null);
  const [menuApproval, setMenuApproval] = useState<{
    open: boolean;
    estimate: CostEstimate;
  } | null>(null);

  function addMenuFiles(files: FileList | null) {
    if (!files) return;
    const additions = Array.from(files).filter((f) => f.type.startsWith('image/'));
    setMenuImages((prev) => [...prev, ...additions].slice(0, 10));
    setMenuExtractError(null);
  }

  function removeMenuFile(idx: number) {
    setMenuImages((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleExtractMenu() {
    if (menuImages.length === 0) return;
    setMenuExtractError(null);
    const estimate = estimateMenuExtractCost(menuImages.length);
    setMenuApproval({ open: true, estimate });
  }

  async function runExtractMenu() {
    setMenuApproval(null);
    setMenuExtracting(true);
    setMenuExtractError(null);
    try {
      const fd = new FormData();
      menuImages.forEach((f) => fd.append('files', f));
      const res = await fetch('/api/projects/extract-menu', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'メニュー抽出に失敗しました');
      }
      // 既存テキストがあれば追記、無ければそのまま。AI出力を編集できるよう textarea に流し込む
      const extracted = String(data.menuText || '').trim();
      if (!extracted) {
        throw new Error('メニュー項目を抽出できませんでした');
      }
      setMenuContext((prev) => {
        const base = prev.trim();
        if (!base) return extracted;
        return `${base}\n\n${extracted}`;
      });
    } catch (e: any) {
      setMenuExtractError(e?.message || 'エラー');
    } finally {
      setMenuExtracting(false);
    }
  }

  async function handleCheck() {
    if (!folderUrl) return;
    setIsChecking(true);
    setErrorMsg(null);
    setCheckInfo(null);
    try {
      const res = await fetch('/api/drive/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || '確認に失敗しました');
      } else {
        setCheckInfo({ folderName: data.folderName, imageCount: data.imageCount });
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'ネットワークエラー');
    } finally {
      setIsChecking(false);
    }
  }

  function handleStart() {
    if (!storeName || !folderUrl || !checkInfo) return;
    setErrorMsg(null);
    setAnalyzeError(null);
    // まずコスト承認を仰ぐ
    const estimate = estimateAnalyzeCost(checkInfo.imageCount);
    setAnalyzeApproval({
      open: true,
      estimate,
      photoCount: checkInfo.imageCount,
    });
  }

  async function runStartApproved() {
    setAnalyzeApproval(null);
    setIsCreating(true);
    setErrorMsg(null);
    setAnalyzeError(null);
    let projectId: string | undefined;
    try {
      // 1. 案件作成
      const createRes = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeName, folderUrl, menuContext }),
      });
      const createData = await createRes.json();
      if (!createRes.ok) {
        throw new Error(createData.error || '案件作成に失敗しました');
      }
      projectId = createData.projectId;

      // 2. AI分析を SSE で実行
      setAnalyzeProgress({ done: 0, total: createData.photoCount, status: 'started' });
      await runAnalyze(projectId!);

      // 3. レビュー画面へ
      router.push(`/projects/${projectId}`);
    } catch (e: any) {
      const message = e?.message || 'エラーが発生しました';
      // 案件作成済みならエラー詳細画面に遷移する選択肢を出す
      setAnalyzeError({ message, projectId });
      setIsCreating(false);
      setAnalyzeProgress(null);
    }
  }

  // SSE で /analyze を購読
  async function runAnalyze(projectId: string) {
    return new Promise<void>((resolve, reject) => {
      fetch(`/api/projects/${projectId}/analyze`, { method: 'POST' })
        .then(async (res) => {
          if (!res.body) {
            reject(new Error('分析レスポンスが取得できません'));
            return;
          }
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const events = buffer.split('\n\n');
            buffer = events.pop() || '';
            for (const ev of events) {
              const line = ev.split('\n').find((l) => l.startsWith('data: '));
              if (!line) continue;
              try {
                const data = JSON.parse(line.slice(6));
                setAnalyzeProgress({
                  done: data.done ?? 0,
                  total: data.total ?? 0,
                  status: data.status,
                });
                if (data.status === 'error') {
                  reject(new Error(data.error || 'AI分析でエラーが発生'));
                  return;
                }
                if (data.status === 'completed') {
                  resolve();
                  return;
                }
              } catch {
                /* skip */
              }
            }
          }
          resolve();
        })
        .catch(reject);
    });
  }

  const showProgress = isCreating && analyzeProgress;
  const pct = showProgress && analyzeProgress.total > 0
    ? Math.round((analyzeProgress.done / analyzeProgress.total) * 100)
    : 0;

  return (
    <div className="min-h-screen" style={{ background: '#1a1611' }}>
      <Header />
      <div className="max-w-4xl mx-auto px-8 py-12">
        <button
          onClick={() => router.push('/projects')}
          className="text-xs tracking-[0.2em] uppercase mb-8 flex items-center gap-1.5 transition-opacity hover:opacity-80"
          style={{ color: '#a09080' }}
        >
          <ChevronLeft className="w-3.5 h-3.5" /> 案件一覧に戻る
        </button>

        <div className="mb-12">
          <div className="text-xs tracking-[0.3em] uppercase mb-3" style={{ color: '#d97757' }}>
            STEP 01 / Import
          </div>
          <h1
            className="text-4xl font-light tracking-tight mb-4"
            style={{ color: '#f5f0e8' }}
          >
            撮影素材の取り込み
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: '#a09080' }}>
            Google Driveのフォルダを指定してください。AIがカテゴリを仮分類し、
            料理写真には店舗情報をもとに料理名候補を提案します。
          </p>
        </div>

        <div className="space-y-5">
          <div className="p-6" style={{ background: '#221d17', border: '1px solid #3a302a' }}>
            <label
              className="block text-xs tracking-[0.2em] uppercase mb-3"
              style={{ color: '#d97757' }}
            >
              店舗情報（料理名の推測精度に影響）
            </label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="例：トラットリア・オルト 銀座本店"
              className="w-full bg-transparent border-b-2 outline-none py-3 text-lg transition-colors"
              style={{
                color: '#f5f0e8',
                borderColor: storeName ? '#d97757' : '#3a302a',
              }}
            />
          </div>

          <div className="p-6" style={{ background: '#221d17', border: '1px solid #3a302a' }}>
            <label
              className="block text-xs tracking-[0.2em] uppercase mb-2"
              style={{ color: '#d97757' }}
            >
              メニュー情報（任意・料理名の精度が大幅向上）
            </label>
            <p className="text-xs mb-3 leading-relaxed" style={{ color: '#7a6f5f' }}>
              メニュー名のリストを貼り付けるか、メニュー画像をアップロードしてください。
              画像から「メニュー名 + 見た目の説明」を自動抽出し、AIが料理写真と照合します。
            </p>

            {/* メニュー画像アップロード */}
            <div
              className="mb-3 p-4"
              style={{ background: '#1a1611', border: '1px dashed #3a302a' }}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="text-[10px] tracking-[0.2em] uppercase" style={{ color: '#a09080' }}>
                  メニュー画像（最大10枚）
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => menuFileRef.current?.click()}
                    className="text-[10px] tracking-[0.15em] uppercase px-3 py-1.5 flex items-center gap-1.5 transition-opacity hover:opacity-80"
                    style={{ background: '#3a302a', color: '#a09080' }}
                  >
                    <ImagePlus className="w-3 h-3" />
                    画像を追加
                  </button>
                  <button
                    type="button"
                    onClick={handleExtractMenu}
                    disabled={menuImages.length === 0 || menuExtracting}
                    className="text-[10px] tracking-[0.15em] uppercase px-3 py-1.5 flex items-center gap-1.5 transition-opacity hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ background: '#d97757', color: '#1a1611' }}
                  >
                    <Wand2 className="w-3 h-3" />
                    {menuExtracting ? '抽出中…' : 'AIで抽出'}
                  </button>
                </div>
                <input
                  ref={menuFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    addMenuFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>

              {menuImages.length > 0 ? (
                <div className="grid grid-cols-4 gap-2">
                  {menuImages.map((f, i) => {
                    const url = URL.createObjectURL(f);
                    return (
                      <div
                        key={`${f.name}-${i}`}
                        className="relative aspect-square overflow-hidden"
                        style={{ background: '#2a241e', border: '1px solid #3a302a' }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={f.name}
                          className="w-full h-full object-cover"
                          onLoad={() => URL.revokeObjectURL(url)}
                        />
                        <button
                          type="button"
                          onClick={() => removeMenuFile(i)}
                          className="absolute top-1 right-1 w-5 h-5 flex items-center justify-center"
                          style={{ background: 'rgba(26, 22, 17, 0.85)', color: '#f5f0e8' }}
                          aria-label="削除"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-[10px] text-center py-3" style={{ color: '#5a4f44' }}>
                  メニュー画像が未選択
                </div>
              )}

              {menuExtractError && (
                <div className="text-[10px] mt-3 px-3 py-2" style={{ background: '#3d1a1a', color: '#d9a09a' }}>
                  {menuExtractError}
                </div>
              )}
            </div>

            <textarea
              value={menuContext}
              onChange={(e) => setMenuContext(e.target.value)}
              placeholder="例：&#10;前菜 - 生ハムとメロン / 季節野菜のバーニャカウダ&#10;パスタ - カルボナーラ / 海老のトマトクリーム&#10;メイン - 牛フィレのグリル / 鴨胸肉のロースト&#10;ドルチェ - ティラミス / パンナコッタ&#10;&#10;または上で画像をアップロード → AIで抽出ボタンで自動入力"
              rows={8}
              className="w-full bg-transparent border outline-none px-4 py-3 text-sm leading-relaxed resize-y"
              style={{
                color: '#f5f0e8',
                borderColor: menuContext ? '#d97757' : '#3a302a',
                fontFamily: 'inherit',
              }}
            />
            <div className="text-[10px] mt-2 text-right" style={{ color: '#7a6f5f' }}>
              {menuContext.length} / 5000 文字
            </div>
          </div>

          <div className="p-6" style={{ background: '#221d17', border: '1px solid #3a302a' }}>
            <div className="flex items-center gap-3 mb-4">
              <FolderOpen className="w-4 h-4" style={{ color: '#d97757' }} />
              <span
                className="text-xs tracking-[0.2em] uppercase"
                style={{ color: '#d97757' }}
              >
                Google Drive 連携
              </span>
            </div>
            <div className="flex gap-3 mb-3">
              <input
                type="text"
                value={folderUrl}
                onChange={(e) => {
                  setFolderUrl(e.target.value);
                  setCheckInfo(null);
                }}
                placeholder="DriveフォルダのURLまたはID"
                className="flex-1 bg-transparent border outline-none px-4 py-3 text-sm"
                style={{ color: '#f5f0e8', borderColor: '#3a302a' }}
              />
              <button
                onClick={handleCheck}
                disabled={!folderUrl || isChecking}
                className="px-6 py-3 text-xs tracking-[0.15em] uppercase transition-opacity hover:opacity-80 disabled:opacity-50"
                style={{ background: '#3a302a', color: '#a09080' }}
              >
                {isChecking ? '確認中…' : '接続確認'}
              </button>
            </div>
            {checkInfo && (
              <div className="text-xs px-4 py-3" style={{ background: '#2a3d35', color: '#a0c0b0' }}>
                ✓ {checkInfo.folderName}（画像 {checkInfo.imageCount} 枚）に接続できます
              </div>
            )}
            {errorMsg && (
              <div className="text-xs px-4 py-3" style={{ background: '#3d1a1a', color: '#d9a09a' }}>
                {errorMsg}
              </div>
            )}
          </div>

          <button
            onClick={handleStart}
            disabled={!storeName || !checkInfo || isCreating}
            className="w-full p-8 transition-opacity hover:opacity-90 disabled:cursor-not-allowed"
            style={{
              background: storeName && checkInfo ? '#d97757' : '#2a241e',
              opacity: storeName && checkInfo && !isCreating ? 1 : 0.5,
            }}
          >
            <div className="flex items-center justify-center gap-3">
              <Sparkles
                className="w-5 h-5"
                style={{ color: storeName && checkInfo ? '#1a1611' : '#7a6f5f' }}
              />
              <span
                className="text-base tracking-[0.1em]"
                style={{ color: storeName && checkInfo ? '#1a1611' : '#7a6f5f' }}
              >
                AI分析を開始
              </span>
            </div>
            <div
              className="text-xs mt-2"
              style={{
                color: storeName && checkInfo ? '#1a1611' : '#7a6f5f',
                opacity: 0.7,
              }}
            >
              {checkInfo
                ? `${checkInfo.imageCount}枚の画像をClaude Visionで分析します`
                : '先にフォルダの接続確認を行ってください'}
            </div>
          </button>
        </div>

        {showProgress && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center"
            style={{ background: 'rgba(26, 22, 17, 0.95)' }}
          >
            <div className="max-w-md w-full px-8">
              <div
                className="text-xs tracking-[0.3em] uppercase mb-6 text-center"
                style={{ color: '#d97757' }}
              >
                AI Analyzing
              </div>
              <div
                className="text-2xl font-light text-center mb-3"
                style={{ color: '#f5f0e8' }}
              >
                画像を分析しています
              </div>
              <div className="text-xs text-center mb-8" style={{ color: '#a09080' }}>
                {analyzeProgress.done} / {analyzeProgress.total} 枚
              </div>
              <div className="h-px mb-3" style={{ background: '#3a302a' }}>
                <div
                  className="h-full transition-all duration-300"
                  style={{ background: '#d97757', width: `${pct}%` }}
                />
              </div>
              <div className="text-xs text-center" style={{ color: '#7a6f5f' }}>
                {analyzeProgress.status === 'started' && '準備中...'}
                {analyzeProgress.status === 'analyzing' && 'カテゴリ判定 + 料理名推測中'}
                {analyzeProgress.status === 'completed' && '完了'}
              </div>
            </div>
          </div>
        )}

        {analyzeError && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center px-4"
            style={{ background: 'rgba(26, 22, 17, 0.92)' }}
            onClick={() => setAnalyzeError(null)}
          >
            <div
              className="max-w-lg w-full"
              style={{ background: '#221d17', border: '1px solid #d97757' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="p-6 flex items-start gap-3"
                style={{ borderBottom: '1px solid #3a302a' }}
              >
                <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" style={{ color: '#d97757' }} />
                <div className="flex-1 min-w-0">
                  <div
                    className="text-xs tracking-[0.3em] uppercase mb-1"
                    style={{ color: '#d97757' }}
                  >
                    AI 分析エラー
                  </div>
                  <div className="text-sm" style={{ color: '#f5f0e8' }}>
                    分析処理が完了しませんでした
                  </div>
                </div>
              </div>
              <div className="p-6 space-y-4">
                <div
                  className="text-xs font-mono whitespace-pre-wrap p-3 leading-relaxed"
                  style={{
                    background: '#1a1611',
                    color: '#d9a09a',
                    border: '1px solid #3a302a',
                    maxHeight: '200px',
                    overflowY: 'auto',
                  }}
                >
                  {analyzeError.message}
                </div>
                <div className="text-[10px] leading-relaxed" style={{ color: '#a09080' }}>
                  ヒント: モデル名・APIキー・Driveアクセス権限のいずれかに問題がある可能性があります。
                  個別写真の「AI判断理由」欄にも詳細が出ていることがあります。
                </div>
              </div>
              <div
                className="p-6 flex items-center justify-end gap-3"
                style={{ borderTop: '1px solid #3a302a' }}
              >
                {analyzeError.projectId && (
                  <button
                    onClick={() => router.push(`/projects/${analyzeError.projectId}`)}
                    className="px-4 py-2 text-xs tracking-[0.15em] uppercase"
                    style={{ background: '#3a302a', color: '#a09080' }}
                  >
                    レビュー画面で確認
                  </button>
                )}
                <button
                  onClick={() => setAnalyzeError(null)}
                  className="px-6 py-2 text-xs tracking-[0.15em] uppercase"
                  style={{ background: '#d97757', color: '#1a1611' }}
                >
                  閉じる
                </button>
              </div>
            </div>
          </div>
        )}

        {analyzeApproval && (
          <CostApprovalDialog
            open={analyzeApproval.open}
            title={`AI分析を開始しますか？（${analyzeApproval.photoCount}枚）`}
            description="Claude Vision API で各写真をカテゴリ判定し、料理写真には料理名を推測します。実行すると下記の費用がAnthropic / Vercel に対して発生します。"
            estimate={analyzeApproval.estimate}
            approveLabel="承認して分析開始"
            onApprove={runStartApproved}
            onCancel={() => setAnalyzeApproval(null)}
          />
        )}

        {menuApproval && (
          <CostApprovalDialog
            open={menuApproval.open}
            title={`メニュー画像から名前を抽出しますか？（${menuImages.length}枚）`}
            description="Claude Vision API でメニュー画像からメニュー名と説明を抽出します。"
            estimate={menuApproval.estimate}
            approveLabel="承認して抽出開始"
            onApprove={runExtractMenu}
            onCancel={() => setMenuApproval(null)}
          />
        )}
      </div>
    </div>
  );
}
