'use client';
import Link from 'next/link';

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold text-xl text-indigo-700">
          <span>PropAI</span>
          <span className="rounded bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-700">
            INDIA
          </span>
        </Link>

        <nav className="flex items-center gap-5 text-sm font-medium text-slate-700">
          <Link href="/" className="hover:text-indigo-700">
            Explore
          </Link>
          <Link href="/dashboard/buyer" className="hover:text-indigo-700">
            Buyer Dashboard
          </Link>
          <Link href="/dashboard/seller" className="hover:text-indigo-700">
            Seller / Dealer
          </Link>
          <Link href="/dashboard/admin" className="hover:text-indigo-700">
            Admin
          </Link>
        </nav>
      </div>
    </header>
  );
}
