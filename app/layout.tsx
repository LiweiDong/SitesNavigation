import type { Metadata } from 'next';
import { Geist, Noto_Serif_SC } from 'next/font/google';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const serif = Noto_Serif_SC({ variable: '--font-serif', subsets: ['latin'], weight: ['500'] });

// Keep the HTML shell fresh across standalone deployments and CDN layers.
// Hashed assets under /_next/static remain immutable and long-lived.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '方舟 · 个人导航',
  description: '把常去的站点收进你的私人互联网入口。',
  icons: {
    icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }, { url: '/favicon.ico', sizes: 'any' }],
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: '方舟 · 个人导航',
    description: '你的私人互联网入口。',
  },
  twitter: {
    card: 'summary',
    title: '方舟 · 个人导航',
    description: '你的私人互联网入口。',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className={`${geistSans.variable} ${serif.variable}`}>
        {children}
      </body>
    </html>
  );
}
