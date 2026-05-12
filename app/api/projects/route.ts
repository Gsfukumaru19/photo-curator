import { NextRequest, NextResponse } from 'next/server';
import { eq, desc, sql } from 'drizzle-orm';
import { auth, getGoogleAccessToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects, photos } from '@/lib/db/schema';
import {
  createDriveClient,
  getFolderInfo,
  listImageFiles,
} from '@/lib/drive/client';
import { extractFolderId } from '@/lib/utils/extract-folder-id';

/**
 * 案件一覧を取得する（仕様書 F-08）。
 */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // 各案件の集計値も含めて取得
  const rows = await db
    .select({
      id: projects.id,
      storeName: projects.storeName,
      driveFolderName: projects.driveFolderName,
      status: projects.status,
      createdAt: projects.createdAt,
      completedAt: projects.completedAt,
      photoCount: sql<number>`(select count(*) from ${photos} where ${photos.projectId} = ${projects.id})`,
      adoptedCount: sql<number>`(select count(*) from ${photos} where ${photos.projectId} = ${projects.id} and ${photos.decision} = 'adopt')`,
    })
    .from(projects)
    .where(eq(projects.createdBy, session.user.id))
    .orderBy(desc(projects.createdAt))
    .limit(100);

  return NextResponse.json({ projects: rows });
}

/**
 * 新規案件を作成し、写真メタを取り込む。
 * AI分析は別エンドポイント (analyze) で実行する想定。
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const storeName = String(body.storeName || '').trim();
  const folderUrl = String(body.folderUrl || '').trim();
  const menuContextRaw = String(body.menuContext || '').trim();
  // 長すぎる入力はトークン消費を抑えるため切り詰め
  const menuContext = menuContextRaw ? menuContextRaw.slice(0, 5000) : null;

  if (!storeName) {
    return NextResponse.json({ error: '店舗名を入力してください' }, { status: 400 });
  }

  const folderId = extractFolderId(folderUrl);
  if (!folderId) {
    return NextResponse.json(
      { error: 'フォルダURLまたはIDの形式が正しくありません' },
      { status: 400 }
    );
  }

  const accessToken = await getGoogleAccessToken(session.user.id);
  if (!accessToken) {
    return NextResponse.json({ error: 'Drive認証が無効です' }, { status: 401 });
  }

  try {
    const drive = createDriveClient(accessToken);
    const folderInfo = await getFolderInfo(drive, folderId);
    if (!folderInfo.canEdit) {
      return NextResponse.json(
        { error: 'このフォルダの編集権限がありません' },
        { status: 403 }
      );
    }

    const files = await listImageFiles(drive, folderId);
    if (files.length === 0) {
      return NextResponse.json(
        { error: 'フォルダに対応する画像ファイルがありません' },
        { status: 400 }
      );
    }

    // 案件レコードを作成
    const [project] = await db
      .insert(projects)
      .values({
        storeName,
        driveFolderId: folderInfo.id,
        driveFolderName: folderInfo.name,
        menuContext,
        status: 'analyzing',
        createdBy: session.user.id,
      })
      .returning();

    // 写真メタをまとめて挿入（AI分析前なので AI項目は null）
    await db.insert(photos).values(
      files.map((f) => ({
        projectId: project.id,
        driveFileId: f.id,
        originalName: f.name,
        thumbnailUrl: f.thumbnailLink || null,
        mimeType: f.mimeType,
        originalParentId: f.parents?.[0] || folderInfo.id,
      }))
    );

    return NextResponse.json({
      projectId: project.id,
      photoCount: files.length,
    });
  } catch (e: any) {
    console.error('Project creation failed:', e);
    return NextResponse.json(
      { error: e?.message || '案件の作成に失敗しました' },
      { status: 500 }
    );
  }
}
