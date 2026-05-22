import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { auth } from '@/lib/auth';
import { extractMenuFromImages } from '@/lib/ai/extract-menu';

export const maxDuration = 120;

const MAX_IMAGES = 10;
// メニュー画像は文字を読む必要があるので AI 分析(1024px) より大きめに保つ
const MAX_DIMENSION = 1800;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/**
 * メニュー画像から「メニュー名 + 見た目の説明」のテキストを抽出する。
 * クライアントは multipart/form-data で `files` フィールドに複数画像を添付する。
 * 戻り値の menuText は projects.menuContext に保存・編集される想定。
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const formData = await req.formData();
  const files = formData.getAll('files');
  if (files.length === 0) {
    return NextResponse.json(
      { error: 'メニュー画像を1枚以上添付してください' },
      { status: 400 }
    );
  }
  if (files.length > MAX_IMAGES) {
    return NextResponse.json(
      { error: `メニュー画像は最大${MAX_IMAGES}枚までです` },
      { status: 400 }
    );
  }

  try {
    const images: { data: string; mimeType: 'image/jpeg' }[] = [];
    for (const f of files) {
      if (!(f instanceof File)) continue;
      if (!ACCEPTED.includes(f.type)) {
        return NextResponse.json(
          { error: `${f.name}: 対応していない画像形式です（jpg/png/webp/gif）` },
          { status: 400 }
        );
      }
      const buf = Buffer.from(await f.arrayBuffer());
      // 文字の判読性を保ちつつトークン消費を抑えるためリサイズ + JPEG化
      const resized = await sharp(buf)
        .rotate()
        .resize(MAX_DIMENSION, MAX_DIMENSION, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({ quality: 88 })
        .toBuffer();
      images.push({ data: resized.toString('base64'), mimeType: 'image/jpeg' });
    }

    if (images.length === 0) {
      return NextResponse.json(
        { error: '有効なメニュー画像がありません' },
        { status: 400 }
      );
    }

    const menuText = await extractMenuFromImages(images);
    return NextResponse.json({ menuText, imageCount: images.length });
  } catch (e: any) {
    console.error('Menu extraction failed:', e);
    return NextResponse.json(
      { error: e?.message || 'メニュー抽出に失敗しました' },
      { status: 500 }
    );
  }
}
