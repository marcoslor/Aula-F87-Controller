import type { Metadata } from 'next';
import { Martian_Mono } from 'next/font/google';
import { AsciiApp } from '@/poc/ascii/AsciiApp';
import '@/poc/ascii/ascii.css';

const martian = Martian_Mono({ subsets: ['latin'], axes: ['wdth'], variable: '--font-martian' });

export const metadata: Metadata = { title: 'F87 Pro in ASCII', robots: { index: false } };

export default function Page() {
  return (
    <div className={martian.variable}>
      <AsciiApp />
    </div>
  );
}
