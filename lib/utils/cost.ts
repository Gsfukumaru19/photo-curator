// API利用コストの試算。実行前にユーザへ承認を仰ぐために使う。
//
// 価格根拠（2026-02時点のAnthropic公式）:
//   Claude Sonnet 4.6: input $3 / MTok, output $15 / MTok
// 画像トークンは公式計算式 (width * height) / 750 をベースに、
// 1024px にリサイズ済みのJPEGで概算 ~1500 input tokens / 枚 として扱う。
//
// JPYレートは 1 USD = 150 JPY として概算表示する。

export const USD_TO_JPY = 150;

// Claude Sonnet 4.6 価格 (USD per 1M tokens)
const CLAUDE_INPUT_PER_MTOK = 3.0;
const CLAUDE_OUTPUT_PER_MTOK = 15.0;

// 1枚あたりの平均トークン数（経験値）
const IMAGE_INPUT_TOKENS = 1500; // 1024x1024リサイズ後の画像
const PROMPT_INPUT_TOKENS = 450; // 店舗名 + メニュー情報込みのプロンプト
const ANALYSIS_OUTPUT_TOKENS = 200; // JSON出力

// メニュー抽出は出力が長め（メニュー名を多数返す）
const MENU_EXTRACT_OUTPUT_TOKENS = 600;

export type CostBreakdown = {
  label: string;
  usd: number;
  jpy: number;
  detail?: string;
};

export type CostEstimate = {
  items: CostBreakdown[];
  totalUsd: number;
  totalJpy: number;
};

function tokensToUsd(inputTokens: number, outputTokens: number): number {
  return (
    (inputTokens / 1_000_000) * CLAUDE_INPUT_PER_MTOK +
    (outputTokens / 1_000_000) * CLAUDE_OUTPUT_PER_MTOK
  );
}

function toJpy(usd: number): number {
  return usd * USD_TO_JPY;
}

/**
 * AI分析（analyze）のコスト試算。
 * photoCount 枚を Claude Sonnet 4.6 で1枚ずつ Vision 分析する想定。
 */
export function estimateAnalyzeCost(photoCount: number): CostEstimate {
  const inputTokensPerPhoto = IMAGE_INPUT_TOKENS + PROMPT_INPUT_TOKENS;
  const outputTokensPerPhoto = ANALYSIS_OUTPUT_TOKENS;
  const totalInput = inputTokensPerPhoto * photoCount;
  const totalOutput = outputTokensPerPhoto * photoCount;
  const claudeUsd = tokensToUsd(totalInput, totalOutput);

  // Blob/Drive/Vercel Functions は枚数1000枚規模でも概ね数円〜数十円に収まる
  // 過小評価を避けるため、Claudeコストの 5% を「その他インフラ」として上乗せ。
  const otherUsd = claudeUsd * 0.05;

  const items: CostBreakdown[] = [
    {
      label: 'Claude Vision API（カテゴリ + 料理名推測）',
      usd: claudeUsd,
      jpy: toJpy(claudeUsd),
      detail: `${photoCount}枚 × 約${inputTokensPerPhoto}入力 + ${outputTokensPerPhoto}出力 tokens`,
    },
    {
      label: 'Vercel Blob / Functions / Drive（概算）',
      usd: otherUsd,
      jpy: toJpy(otherUsd),
      detail: 'サムネイル保存・関数実行・Drive転送の合計目安',
    },
  ];

  const totalUsd = items.reduce((s, i) => s + i.usd, 0);
  return { items, totalUsd, totalJpy: toJpy(totalUsd) };
}

/**
 * メニュー画像抽出のコスト試算。
 * imageCount 枚のメニュー画像から名前一覧を抽出する。
 */
export function estimateMenuExtractCost(imageCount: number): CostEstimate {
  const inputTokensPerImage = IMAGE_INPUT_TOKENS + 200; // プロンプトはやや短め
  const outputTokensPerImage = MENU_EXTRACT_OUTPUT_TOKENS;
  const totalInput = inputTokensPerImage * imageCount;
  const totalOutput = outputTokensPerImage * imageCount;
  const claudeUsd = tokensToUsd(totalInput, totalOutput);

  const items: CostBreakdown[] = [
    {
      label: 'Claude Vision API（メニュー名抽出）',
      usd: claudeUsd,
      jpy: toJpy(claudeUsd),
      detail: `${imageCount}枚 × 約${inputTokensPerImage}入力 + ${outputTokensPerImage}出力 tokens`,
    },
  ];
  const totalUsd = items.reduce((s, i) => s + i.usd, 0);
  return { items, totalUsd, totalJpy: toJpy(totalUsd) };
}

/**
 * サムネイル再生成のコスト試算。
 * AI分析は走らず、Drive ダウンロード + Vercel Blob 保存のみなので極小。
 */
export function estimateRebuildThumbnailsCost(photoCount: number): CostEstimate {
  // 1枚あたり ~300KB の JPEG を Blob に保存。
  const sizeMb = (photoCount * 0.3) / 1.0;
  // ストレージは1ヶ月 $0.023/GB、転送は $0.05/GB を雑に合算。
  const blobUsd = (sizeMb / 1024) * (0.023 + 0.05);

  const items: CostBreakdown[] = [
    {
      label: 'Vercel Blob ストレージ + 転送',
      usd: blobUsd,
      jpy: toJpy(blobUsd),
      detail: `${photoCount}枚 × 約300KB = 約${sizeMb.toFixed(1)} MB`,
    },
  ];
  const totalUsd = items.reduce((s, i) => s + i.usd, 0);
  return { items, totalUsd, totalJpy: toJpy(totalUsd) };
}

/**
 * USD/JPY のフォーマット（表示用）。
 */
export function formatUsd(usd: number): string {
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  if (usd < 1) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}

export function formatJpy(jpy: number): string {
  if (jpy < 1) return `¥${jpy.toFixed(2)}`;
  if (jpy < 10) return `¥${jpy.toFixed(1)}`;
  return `¥${Math.round(jpy).toLocaleString('ja-JP')}`;
}
