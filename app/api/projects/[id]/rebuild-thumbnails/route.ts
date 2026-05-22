import { NextRequest } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { auth, getGoogleAccessToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects, photos } from '@/lib/db/schema';
import { createDriveClient, downloadResizedJpeg, withRetry } from '@/lib/drive/client';
import { analyzeImagesInParallel } from '@/lib/ai/analyze';
import { uploadPhotoThumbnail } from '@/lib/storage/blob';

export const maxDuration = 800;

/**
 * 既存案件のサムネイルを Drive から再ダウンロードして Blob に保存し直す。
 * Drive の thumbnailLink が短時間で失効するため、過去案件のレビューを継続する用の救済ボタン。
 * Server-Sent Events で進捗を配信する（フォーマットは /analyze と同じ）。
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response('Unauthorized', { status: 401 });
  }
  const userId = session.user.id;

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, params.id), eq(projects.createdBy, userId)))
    .limit(1);
  if (!project) {
    return new Response('Project not found', { status: 404 });
  }

  const accessToken = await getGoogleAccessToken(userId);
  if (!accessToken) {
    return new Response('Drive auth invalid', { status: 401 });
  }

  const targetPhotos = await db
    .select()
    .from(photos)
    .where(eq(photos.projectId, project.id));

  const drive = createDriveClient(accessToken);
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      send({ status: 'started', total: targetPhotos.length, done: 0 });

      try {
        const results = await analyzeImagesInParallel<
          typeof targetPhotos[number],
          { thumbnailUrl: string }
        >(
          targetPhotos,
          async (photo) => {
            const { buffer } = await withRetry(() =>
              downloadResizedJpeg(drive, photo.driveFileId)
            );
            const thumbnailUrl = await uploadPhotoThumbnail(project.id, photo.id, buffer);
            return { thumbnailUrl };
          },
          5,
          (done, total) => {
            send({ status: 'analyzing', done, total });
          }
        );

        let errorCount = 0;
        for (let i = 0; i < targetPhotos.length; i++) {
          const photo = targetPhotos[i];
          const r = results[i];
          if (!r || 'error' in r) {
            errorCount++;
            continue;
          }
          await db
            .update(photos)
            .set({ thumbnailUrl: r.thumbnailUrl, updatedAt: new Date() })
            .where(eq(photos.id, photo.id));
        }

        send({
          status: 'completed',
          done: targetPhotos.length,
          total: targetPhotos.length,
          errorCount,
        });
      } catch (e: any) {
        console.error('Rebuild thumbnails failed:', e);
        send({ status: 'error', error: e?.message || String(e) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
