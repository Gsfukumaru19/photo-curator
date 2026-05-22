import { NextRequest, NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects } from '@/lib/db/schema';
import { deleteProjectBlobs } from '@/lib/storage/blob';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, params.id), eq(projects.createdBy, session.user.id)))
    .limit(1);

  if (!project) {
    return NextResponse.json({ error: '案件が見つかりません' }, { status: 404 });
  }

  return NextResponse.json({ project });
}

/**
 * 案件を削除する。
 * photos / actionLogs は schema 側で onDelete: cascade されている。
 * Google Drive 上のフォルダ・ファイルは触らない（ユーザー所有のため誤削除リスク回避）。
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const result = await db
    .delete(projects)
    .where(and(eq(projects.id, params.id), eq(projects.createdBy, session.user.id)))
    .returning({ id: projects.id });

  if (result.length === 0) {
    return NextResponse.json({ error: '案件が見つかりません' }, { status: 404 });
  }

  // 案件削除時にサムネイルBlobもクリーンアップ（失敗してもDB削除は確定済み）
  try {
    await deleteProjectBlobs(result[0].id);
  } catch (cleanupErr) {
    console.error('Blob cleanup on delete failed:', cleanupErr);
  }

  return NextResponse.json({ ok: true, deletedId: result[0].id });
}
