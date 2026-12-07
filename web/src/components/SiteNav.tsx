import Link from 'next/link';
import { Mark } from './Mark';

// The top bar shared by the landing page and the séance.
export default function SiteNav({ overlay = false, active }: { overlay?: boolean; active?: 'seance' }) {
  return (
    <nav className={`${overlay ? 'absolute inset-x-0 top-0 z-10' : ''} flex items-center justify-between px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 sm:pt-6`}>
      <Link href="/" aria-label="Necropolis home" className="flex items-center gap-2.5 text-zinc-100 hover:text-white">
        <Mark width={22} />
        <span className="font-display text-xl font-semibold tracking-[0.06em] sm:text-2xl">Necropolis</span>
      </Link>
      <div className="flex items-center gap-1 text-sm text-zinc-400 sm:gap-3">
        <Link href="/#how" className="hidden rounded-lg px-3 py-2 hover:text-zinc-100 sm:inline">How it works</Link>
        <Link href="/city" className="rounded-lg px-3 py-2 hover:text-zinc-100">Graveyard</Link>
        <Link href="/seance" className={`rounded-lg border px-3 py-2 ${active === 'seance' ? 'border-emerald-400/70 bg-emerald-400/20 text-emerald-100' : 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/20'}`}>Séance</Link>
      </div>
    </nav>
  );
}
