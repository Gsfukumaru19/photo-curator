import type { Photo } from '@/lib/db/schema';

/**
 * 操作ログCSV を生成する（仕様書 F-07）。
 * Excel互換のため UTF-8 with BOM。
 */
export function generateActionLogCSV(
  photos: Photo[],
  storeName: string
): string {
  const header = [
    'file_id',
    'original_name',
    'original_parent_id',
    'new_parent_id',
    'category',
    'tag',
    'decision',
    'ai_category',
    'ai_tag',
    'ai_confidence',
    'edited',
    'updated_at',
  ];

  const rows = photos.map((p) => [
    p.driveFileId,
    p.originalName,
    p.originalParentId || '',
    p.newParentId || '',
    p.finalCategory || p.aiCategory || '',
    p.finalTag || p.aiTag || '',
    p.decision || '',
    p.aiCategory || '',
    p.aiTag || '',
    p.aiConfidence?.toString() ?? '',
    p.edited ? '1' : '0',
    p.updatedAt instanceof Date ? p.updatedAt.toISOString() : String(p.updatedAt),
  ]);

  const escapeCell = (cell: string) => {
    const s = String(cell ?? '');
    if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [
    `# Photo Curator log: ${storeName}`,
    `# generated_at: ${new Date().toISOString()}`,
    header.join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];

  // BOM + CRLF
  return '﻿' + lines.join('\r\n');
}
