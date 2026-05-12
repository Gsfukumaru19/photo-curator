import { NextRequest, NextResponse } from 'next/server';
import { auth, getGoogleAccessToken } from '@/lib/auth';
import { createDriveClient, getFolderInfo, listImageFiles } from '@/lib/drive/client';
import { extractFolderId } from '@/lib/utils/extract-folder-id';

/**
 * 取り込み画面でフォルダURLが正しいかを事前チェックする。
 * フォルダの存在、編集権限、画像枚数を返す。
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const folderId = extractFolderId(body.folderUrl || '');
  if (!folderId) {
    return NextResponse.json(
      { error: 'フォルダURLまたはIDの形式が正しくありません' },
      { status: 400 }
    );
  }

  const accessToken = await getGoogleAccessToken(session.user.id);
  if (!accessToken) {
    return NextResponse.json(
      { error: 'Google Driveの認証が無効です。再ログインしてください' },
      { status: 401 }
    );
  }

  try {
    const drive = createDriveClient(accessToken);
    const info = await getFolderInfo(drive, folderId);

    if (!info.canEdit) {
      return NextResponse.json(
        {
          error:
            'このフォルダには編集権限がありません。Driveの共有設定で「編集者」権限が付与されているか確認してください。',
        },
        { status: 403 }
      );
    }

    const files = await listImageFiles(drive, folderId);
    return NextResponse.json({
      folderId: info.id,
      folderName: info.name,
      imageCount: files.length,
      canEdit: info.canEdit,
    });
  } catch (e: any) {
    console.error('Drive folder check failed:', e);
    return NextResponse.json(
      { error: e?.message || 'フォルダの読み取りに失敗しました' },
      { status: 500 }
    );
  }
}
