'use client';

import { signIn } from 'next-auth/react';
import { Sparkles } from 'lucide-react';

export default function SignInPage() {
  return (
    <div
      className="min-h-screen flex items-center justify-center px-8"
      style={{ background: '#1a1611' }}
    >
      <div className="max-w-md w-full">
        <div className="mb-12 text-center">
          <div className="flex items-center justify-center gap-3 mb-6">
            <div className="w-2 h-2 rounded-full" style={{ background: '#d97757' }} />
            <div>
              <div
                className="text-xs tracking-[0.3em] uppercase"
                style={{ color: '#a09080' }}
              >
                ALT Communications
              </div>
              <div className="text-base tracking-wider" style={{ color: '#f5f0e8' }}>
                Photo Curator
              </div>
            </div>
          </div>
          <h1 className="text-3xl font-light tracking-tight mb-3" style={{ color: '#f5f0e8' }}>
            撮影写真の選定・整理ツール
          </h1>
          <p className="text-sm" style={{ color: '#a09080' }}>
            Googleアカウントでログインしてください。
            <br />
            Driveへのアクセス許可が必要です。
          </p>
        </div>

        <button
          onClick={() => signIn('google', { callbackUrl: '/projects' })}
          className="w-full p-5 transition-opacity hover:opacity-90 flex items-center justify-center gap-3"
          style={{ background: '#d97757', color: '#1a1611' }}
        >
          <Sparkles className="w-4 h-4" />
          <span className="text-sm tracking-[0.15em] uppercase">Googleでログイン</span>
        </button>

        <div className="mt-8 text-center text-xs" style={{ color: '#7a6f5f' }}>
          v0.1 prototype · Anthropic Claude × Google Drive
        </div>
      </div>
    </div>
  );
}
