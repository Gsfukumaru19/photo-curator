import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          base: '#1a1611',
          card: '#221d17',
          elevated: '#2a241e',
          border: '#3a302a',
        },
        text: {
          primary: '#f5f0e8',
          secondary: '#a09080',
          muted: '#7a6f5f',
        },
        brand: {
          DEFAULT: '#d97757',
          dish: '#d97757',
          interior: '#8b6f47',
          exterior: '#6b8e7f',
          drink: '#a85d9e',
          other: '#7a7a7a',
        },
      },
      fontFamily: {
        sans: ['"Noto Sans JP"', '"Hiragino Sans"', 'sans-serif'],
        mono: ['"SF Mono"', 'Menlo', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
