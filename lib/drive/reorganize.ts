import type { drive_v3 } from 'googleapis';
import { createFolder, moveFile, withRetry } from './client';
import type { Photo } from '@/lib/db/schema';

const CATEGORY_LABELS: Record<string, string> = {
  dish: '料理',
  drink: 'ドリンク',
  interior: '内観',
  exterior: '外観',
  other: 'その他',
};

export type ReorganizePlan = {
  rootFolderId: string;
  adoptedFolderName: string; // '01_採用'
  rejectedFolderName: string; // '02_見送り'
  /** 採用 → カテゴリ → サブフォルダ(tag) → photos */
  adoptedTree: Record<string, Record<string, Photo[]>>;
  rejectedPhotos: Photo[];
};

export type ReorganizeResult = {
  movedCount: number;
  errors: Array<{ photoId: string; error: string }>;
  /** 各写真の元/新parent記録（CSV出力＆DB更新用） */
  moves: Array<{ photoId: string; oldParentId: string; newParentId: string }>;
};

/**
 * レビュー結果から振り分けプランを構築する。
 * Drive操作は行わず、構造を返すだけ。
 */
export function buildReorganizePlan(
  rootFolderId: string,
  photos: Photo[]
): ReorganizePlan {
  const adoptedTree: Record<string, Record<string, Photo[]>> = {};
  const rejectedPhotos: Photo[] = [];

  for (const p of photos) {
    if (p.decision === 'reject') {
      rejectedPhotos.push(p);
      continue;
    }
    if (p.decision !== 'adopt') continue; // null は無視

    const categoryId = p.finalCategory || p.aiCategory || 'other';
    const categoryLabel = CATEGORY_LABELS[categoryId] || 'その他';

    // 全カテゴリで tag をサブフォルダ名に使う
    const tag = (p.finalTag || p.aiTag || '').trim();
    const subKey = tag || '_';

    if (!adoptedTree[categoryLabel]) adoptedTree[categoryLabel] = {};
    if (!adoptedTree[categoryLabel][subKey]) adoptedTree[categoryLabel][subKey] = [];
    adoptedTree[categoryLabel][subKey].push(p);
  }

  return {
    rootFolderId,
    adoptedFolderName: '01_採用',
    rejectedFolderName: '02_見送り',
    adoptedTree,
    rejectedPhotos,
  };
}

/**
 * プランに従って実際にDriveにフォルダを作成し、写真を移動する。
 * 元フォルダは削除しない（リカバリの足がかり - 仕様書 F-06）。
 */
export async function executeReorganize(
  drive: drive_v3.Drive,
  plan: ReorganizePlan
): Promise<ReorganizeResult> {
  const result: ReorganizeResult = {
    movedCount: 0,
    errors: [],
    moves: [],
  };

  // 1. ルート直下に「01_採用」「02_見送り」フォルダを作成
  const adoptedRootId = await withRetry(() =>
    createFolder(drive, plan.adoptedFolderName, plan.rootFolderId)
  );
  const rejectedRootId = await withRetry(() =>
    createFolder(drive, plan.rejectedFolderName, plan.rootFolderId)
  );

  // 2. 採用ツリーのフォルダ作成 + ファイル移動
  for (const [categoryLabel, subfolders] of Object.entries(plan.adoptedTree)) {
    const categoryFolderId = await withRetry(() =>
      createFolder(drive, categoryLabel, adoptedRootId)
    );

    for (const [subName, photos] of Object.entries(subfolders)) {
      // '_' は直下扱い（料理名がないケース）
      const targetFolderId =
        subName === '_'
          ? categoryFolderId
          : await withRetry(() =>
              createFolder(drive, sanitizeFolderName(subName), categoryFolderId)
            );

      for (const photo of photos) {
        try {
          const oldParent = photo.originalParentId || plan.rootFolderId;
          await withRetry(() =>
            moveFile(drive, photo.driveFileId, targetFolderId, oldParent)
          );
          result.moves.push({
            photoId: photo.id,
            oldParentId: oldParent,
            newParentId: targetFolderId,
          });
          result.movedCount++;
        } catch (e: any) {
          result.errors.push({
            photoId: photo.id,
            error: e?.message || String(e),
          });
        }
      }
    }
  }

  // 3. 見送りフォルダへの移動（カテゴリ分けなし）
  for (const photo of plan.rejectedPhotos) {
    try {
      const oldParent = photo.originalParentId || plan.rootFolderId;
      await withRetry(() =>
        moveFile(drive, photo.driveFileId, rejectedRootId, oldParent)
      );
      result.moves.push({
        photoId: photo.id,
        oldParentId: oldParent,
        newParentId: rejectedRootId,
      });
      result.movedCount++;
    } catch (e: any) {
      result.errors.push({
        photoId: photo.id,
        error: e?.message || String(e),
      });
    }
  }

  return result;
}

/**
 * フォルダ名として使えない文字を除去する。
 * Driveでは / は使えないなど。
 */
function sanitizeFolderName(name: string): string {
  return name
    .replace(/[\/\\:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100); // 念のため上限
}
