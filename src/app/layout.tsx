import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';

export const metadata: Metadata = {
  title: 'PropAI India | AI-Powered Verified Real Estate Marketplace',
  description:
    'Discover verified properties across India with our multilingual AI Real Estate Assistant. Unlock verified seller contacts transparently.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col antialiased">
        <Navbar />
        <main className="flex-1">{children}</main>
        <footer className="border-t bg-white py-6 text-center text-xs text-slate-500">
          <p>
            PropAI India • Verified Real Estate Marketplace • Payments unlock verified seller
            contact details only and do not guarantee ownership, legal title, or availability.
          </p>
        </footer>
      </body>
    </html>
  );
}
