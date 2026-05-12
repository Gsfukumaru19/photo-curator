'use client';

import { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

/**
 * Driveのサムネイルを表示する。
 * thumbnailLink は短時間で失効する場合があるので、エラー時はフォールバック表示。
 */
export function DriveThumbnail({
  url,
  alt,
  className,
}: {
  url?: string | null;
  alt: string;
  className?: string;
}) {
  const [errored, setErrored] = useState(false);

  if (!url || errored) {
    return (
      <div
        className={`flex items-center justify-center w-full h-full ${className || ''}`}
        style={{
          background: 'linear-gradient(135deg, #2a241e 0%, #1a1611 100%)',
        }}
      >
        <div className="text-center px-2" style={{ color: '#5a4f44' }}>
          <ImageIcon className="w-6 h-6 mx-auto mb-1 opacity-60" />
          <div className="text-[10px] font-mono opacity-70 truncate max-w-[140px]">{alt}</div>
        </div>
      </div>
    );
  }

  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={url}
      alt={alt}
      className={`w-full h-full object-cover ${className || ''}`}
      onError={() => setErrored(true)}
      loading="lazy"
      referrerPolicy="no-referrer"
    />
  );
}
