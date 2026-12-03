import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Gemini IDX Pro — Terminal Analisa Saham BEI',
  description:
    'Sistem Analisa Teknikal Saham Indonesia berbasis Elliott Wave, Fibonacci, dan Bandarmology bertenaga Google Gemini Pro.',
};

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#07110f',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="font-sans bg-terminal-950 text-terminal-200 min-h-screen antialiased selection:bg-mint/25 selection:text-mint-light">
        {children}
      </body>
    </html>
  );
}
