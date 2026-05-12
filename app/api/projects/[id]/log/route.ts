import { NextRequest } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects, photos } from '@/lib/db/schema';
import { generateActionLogCSV } from '@/lib/utils/csv';

/**
 * 操作ログCSVをダウンロードする（仕様書 F-07）。
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response('Unauthorized', { status: 401 });
  }

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, params.id), eq(projects.createdBy, session.user.id)))
    .limit(1);
  if (!project) {
    return new Response('Project not found', { status: 404 });
  }

  const list = await db
    .select()
    .from(photos)
    .where(eq(photos.projectId, project.id));

  const csv = generateActionLogCSV(list, project.storeName);
  const safeStoreName = project.storeName.replace(/[\/\\:*?"<>|\s]/g, '_');
  const date = new Date().toISOString().slice(0, 10);
  const filename = `photo-curator_${safeStoreName}_${date}.csv`;

  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
