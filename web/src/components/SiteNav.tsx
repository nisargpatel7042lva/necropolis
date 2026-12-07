import Link from 'next/link';
import { Mark } from './Mark';
import { ShareButton } from './ShareBar';

// The top bar shared by the landing page and the séance.
export default function SiteNav({ overlay = false, active }: { overlay?: boolean; active?: 'seance' }) {
  return (
    <nav className={`${overlay ? 'absolute inset-x-0 top-0 z-10' : ''} mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 sm:pt-6`}>
      <Link href="/" aria-label="Necropolis home" className="flex shrink-0 items-center gap-2 rounded-lg sm:gap-2.5 text-zinc-100 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-300">
        <Mark width={20} />
        <span className="font-display text-lg font-semibold tracking-[0.04em] sm:text-2xl sm:tracking-[0.06em]">Necropolis</span>
      </Link>
      <div className="flex items-center gap-0.5 text-sm sm:gap-1">
        <Link href="/#how" className="btn btn-ghost hidden md:inline-flex">How it works</Link>
        <Link href="/city" className="btn btn-ghost px-2 sm:px-3">Graveyard</Link>
        <ShareButton />
        <Link
          href="/seance"
          aria-current={active === 'seance' ? 'page' : undefined}
          className={`btn ml-1 px-3 py-2 sm:px-3.5 ${active === 'seance' ? 'border border-emerald-400/60 bg-emerald-400/15 text-emerald-100' : 'btn-primary'}`}
        >
          Séance
        </Link>
      </div>
    </nav>
  );
}
