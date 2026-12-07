import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NEX WORLD — пространство общения',
  description: 'Современный мессенджер нового поколения.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
