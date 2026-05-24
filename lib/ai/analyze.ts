import Anthropic from '@anthropic-ai/sdk';
import { buildAnalysisPrompt } from './prompt';

if (!process.env.ANTHROPIC_API_KEY) {
  console.warn('ANTHROPIC_API_KEY is not set - AI analysis will fail');
}

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// 仕様書 F-02 推奨モデル（最新の Sonnet 4.6）
const MODEL = 'claude-sonnet-4-6';

export type AnalysisResult = {
  category: 'dish' | 'interior' | 'exterior' | 'drink' | 'other';
  tag: string;
  confidence: number;
  reasoning: string;
};

const VALID_CATEGORIES = new Set(['dish', 'interior', 'exterior', 'drink', 'other']);

/**
 * Claude Vision API で画像を1枚分析する。
 *
 * @param imageBase64 画像のBase64文字列
 * @param mimeType image/jpeg, image/png, image/webp のいずれか
 * @param storeName 店舗名（プロンプトに含める）
 * @param menuContext 任意のメニュー情報（料理名候補リスト等）。あれば優先参照される
 */
export async function analyzeImage(
  imageBase64: string,
  mimeType: string,
  storeName: string,
  menuContext?: string | null
): Promise<AnalysisResult> {
  const supportedMime = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const safeMime = supportedMime.includes(mimeType) ? mimeType : 'image/jpeg';

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 500,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: safeMime as any,
              data: imageBase64,
            },
          },
          {
            type: 'text',
            text: buildAnalysisPrompt(storeName, menuContext),
          },
        ],
      },
    ],
  });

  // テキストブロックを取り出す
  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock || textBlock.type !== 'text') {
    throw new Error('AI response did not contain text');
  }

  return parseAnalysisResponse(textBlock.text);
}

/**
 * AIの返答テキストをパースする。
 * Claudeは時々 ```json ブロックで返してくるので除去する。
 */
function parseAnalysisResponse(text: string): AnalysisResult {
  let cleaned = text.trim();
  // markdown コードブロックを剥がす
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // JSONとして読めない場合、テキスト中からJSONらしき部分を抽出
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error(`AI response is not valid JSON: ${cleaned.slice(0, 200)}`);
    }
    parsed = JSON.parse(match[0]);
  }

  const category = String(parsed.category || 'other').toLowerCase();
  // 後方互換：旧フィールド dish_name でも受け付ける
  const tag = String(parsed.tag || parsed.dish_name || '');
  return {
    category: (VALID_CATEGORIES.has(category) ? category : 'other') as AnalysisResult['category'],
    tag,
    confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
    reasoning: String(parsed.reasoning || '').slice(0, 200),
  };
}

/**
 * 複数画像を並列で分析する（同時実行数を制限）。
 * Claude APIのレート制限とコスト管理のため、5並列に絞る。
 */
export async function analyzeImagesInParallel<T, R = AnalysisResult>(
  items: T[],
  fn: (item: T, index: number) => Promise<R>,
  concurrency = 5,
  onProgress?: (done: number, total: number) => void
): Promise<Array<R | { error: string }>> {
  const results: Array<R | { error: string }> = new Array(items.length);
  let nextIndex = 0;
  let doneCount = 0;

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const i = nextIndex++;
      if (i >= items.length) break;
      try {
        results[i] = await fn(items[i], i);
      } catch (e: any) {
        const msg = e?.message || String(e);
        const status = e?.status || e?.response?.status;
        const type = e?.error?.type || e?.code;
        const detail = [msg, status && `status=${status}`, type && `type=${type}`]
          .filter(Boolean)
          .join(' | ');
        results[i] = { error: detail };
      }
      doneCount++;
      if (onProgress) onProgress(doneCount, items.length);
    }
  });

  await Promise.all(workers);
  return results;
}
