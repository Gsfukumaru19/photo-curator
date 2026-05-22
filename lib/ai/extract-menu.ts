import Anthropic from '@anthropic-ai/sdk';

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = 'claude-sonnet-4-6';

type MenuImage = {
  data: string; // base64
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
};

const PROMPT = `これは飲食店のメニュー画像です。掲載されているメニュー（料理・ドリンク）をすべて抽出し、後段の写真分類AIが「料理写真とメニュー名を照合する」ために使えるよう、以下のフォーマットで出力してください。

# 出力フォーマット
- {メニュー名}: {視覚的な説明}

# 視覚的な説明の書き方
- メニュー画像に料理写真が載っている → その写真から見た目を具体的に書く（色・形・盛り付け・主要食材）
- 写真が載っていない → 料理名・ジャンルから想定される見た目を簡潔に推測する
- 30〜80文字程度。長すぎても短すぎてもダメ

# 例
- マルゲリータ: 円形のピザ。赤いトマトソース、白いモッツァレラ、緑のバジルが散る
- カルボナーラ: 黄色いクリームソースのスパゲッティ。黒胡椒とベーコン入り
- ハイボール: 細長いグラスに氷とウイスキーソーダ。レモン添え
- ティラミス: 四角いガラスカップ。茶色いココア粉、白いマスカルポーネクリーム層

# ルール
- カテゴリ見出し（前菜/メイン/デザート/フード/ドリンク等）が画像にあればその下にぶら下げる
- 価格・カロリー・注釈などは省略
- ドリンクも同様に書き出す
- 全アイテム漏れなく
- 完全な日本語で
- 余計な前置きや締めの文章は一切不要。リストだけを返す`;

/**
 * メニュー画像(1〜N枚) から「メニュー名 + 見た目の説明」のテキストを抽出する。
 * このテキストは projects.menuContext に積まれ、各写真の分析プロンプトに混ぜられる。
 */
export async function extractMenuFromImages(
  images: MenuImage[]
): Promise<string> {
  if (images.length === 0) return '';

  const content: Anthropic.MessageParam['content'] = images.map((img) => ({
    type: 'image' as const,
    source: {
      type: 'base64' as const,
      media_type: img.mimeType,
      data: img.data,
    },
  }));
  content.push({ type: 'text', text: PROMPT });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 4000,
    messages: [{ role: 'user', content }],
  });

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock || textBlock.type !== 'text') {
    throw new Error('AI response did not contain text');
  }
  return textBlock.text.trim();
}
