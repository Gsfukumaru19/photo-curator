/**
 * Google DriveのURLまたはIDからフォルダIDを抽出する。
 *
 * 受け付ける形式:
 *  - https://drive.google.com/drive/folders/1ABC...XYZ
 *  - https://drive.google.com/drive/folders/1ABC...XYZ?usp=sharing
 *  - https://drive.google.com/drive/u/0/folders/1ABC...XYZ
 *  - 1ABC...XYZ （IDそのまま）
 */
export function extractFolderId(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();

  // フルURLパターン
  const urlMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (urlMatch) return urlMatch[1];

  // IDっぽい形（25〜44文字、英数記号）
  if (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}
