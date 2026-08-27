import type { Metadata } from 'next';
import { Geist, Noto_Serif_SC } from 'next/font/google';
import './globals.css';

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const serif = Noto_Serif_SC({ variable: '--font-serif', subsets: ['latin'], weight: ['500'] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: '方舟 · 个人导航',
  description: '把常去的站点收进你的私人互联网入口。',
  openGraph: {
    title: '方舟 · 个人导航',
    description: '你的私人互联网入口。',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: '方舟，你的私人互联网入口' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: '方舟 · 个人导航',
    description: '你的私人互联网入口。',
    images: ['/og.png'],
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
