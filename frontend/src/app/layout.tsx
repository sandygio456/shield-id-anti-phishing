import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/Navbar';

const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'SHIELD.ID — Deteksi Indikasi Phishing & Literasi Keamanan Digital',
  description:
    'Platform analisis risiko pesan mencurigakan berbasis Hybrid Heuristik-NLP, OCR Screenshot, simulasi literasi Pre/Post-Test, dan evaluasi SUS.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className={`${jakarta.className} min-h-screen bg-[#F4F2ED] text-[#171717] antialiased`}>
        <Navbar />
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
