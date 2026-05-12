import { NextRequest, NextResponse } from 'next/server';
import { eq, and, desc } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects, shares } from '@/lib/db/schema';

/**
 * 案件のシェアURLを発行する（ディレクターのみ）。
 * - viewerLabel: 共有相手の表示名（任意）
 * - expiresInDays: 何日後に失効させるか（任意・デフォルト 30 日）
 */
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // 所有者確認
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, params.id), eq(projects.createdBy, session.user.id)))
    .limit(1);
  if (!project) {
    return NextResponse.json({ error: '案件が見つかりません' }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const viewerLabel = body.viewerLabel ? String(body.viewerLabel).slice(0, 100) : null;
  const expiresInDays =
    typeof body.expiresInDays === 'number' && body.expiresInDays > 0
      ? Math.min(body.expiresInDays, 365)
      : 30;
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

  const token = randomUUID();
  const [share] = await db
    .insert(shares)
    .values({
      projectId: project.id,
      token,
      viewerLabel,
      expiresAt,
      createdBy: session.user.id,
    })
    .returning();

  return NextResponse.json({ share });
}

/**
 * 案件のシェア一覧を取得する。
 */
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

  const list = await db
    .select()
    .from(shares)
    .where(eq(shares.projectId, project.id))
    .orderBy(desc(shares.createdAt));

  return NextResponse.json({ shares: list });
}
