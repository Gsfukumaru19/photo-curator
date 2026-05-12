'use client';

import Link from 'next/link';
import { signOut } from 'next-auth/react';

export function Header({ userName }: { userName?: string | null }) {
  return (
    <header style={{ borderBottom: '1px solid #3a302a' }}>
      <div className="max-w-7xl mx-auto px-8 py-5 flex items-center justify-between">
        <Link href="/projects" className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full" style={{ background: '#d97757' }} />
          <div>
            <div
              className="text-xs tracking-[0.3em] uppercase"
              style={{ color: '#a09080' }}
            >
              ALT Communications
            </div>
            <div className="text-sm tracking-wider" style={{ color: '#f5f0e8' }}>
              Photo Curator
            </div>
          </div>
        </Link>
        <div className="flex items-center gap-4">
          {userName && (
            <span className="text-xs" style={{ color: '#a09080' }}>
              {userName}
            </span>
          )}
          <button
            onClick={() => signOut({ callbackUrl: '/signin' })}
            className="text-xs tracking-[0.15em] uppercase transition-opacity hover:opacity-70"
            style={{ color: '#7a6f5f' }}
          >
            ログアウト
          </button>
        </div>
      </div>
    </header>
  );
}
