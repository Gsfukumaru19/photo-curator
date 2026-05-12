/**
 * 料理名の正規化。
 * AIが微妙に違う名前で返した場合（「鴨ロースト」「鴨のロースト」）に
 * グループが分裂しないようにする（前回フィードバックの対応）。
 *
 * 戦略：
 * 1. 同案件内の既出料理名と類似度を計算
 * 2. 一定以上似ていれば既出名に寄せる
 *
 * 完全な解決ではなく、レビュー時にディレクターが手動マージできるUIも別途用意する想定。
 */

/**
 * 文字列を正規化用の比較キーに変換する。
 * 全角半角・スペース・記号の差を吸収。
 */
function normalizeKey(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s　・，、。\-_「」『』\(\)（）\[\]【】]/g, '')
    .trim();
}

/**
 * Levenshtein 距離を計算（文字単位）。
 */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

/**
 * 類似度（0〜1）。1が完全一致。
 */
export function similarity(a: string, b: string): number {
  const na = normalizeKey(a);
  const nb = normalizeKey(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;

  const dist = levenshtein(na, nb);
  const maxLen = Math.max(na.length, nb.length);
  return 1 - dist / maxLen;
}

/**
 * 候補名のリストから、与えられた名前と類似する既出名を見つける。
 * しきい値以上ならその既出名を返し、それ未満なら新規扱いで元の名前を返す。
 *
 * @param name 新しい料理名
 * @param existing 既出の料理名リスト
 * @param threshold 類似度しきい値（デフォルト 0.75）
 */
export function canonicalizeDishName(
  name: string,
  existing: string[],
  threshold = 0.75
): string {
  if (!name) return name;

  let bestName = name;
  let bestScore = 0;

  for (const e of existing) {
    if (!e) continue;
    const score = similarity(name, e);
    if (score >= threshold && score > bestScore) {
      bestScore = score;
      bestName = e;
    }
  }
  return bestName;
}
