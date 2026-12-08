'use client';

import { useEffect, useRef, type ElementType, type ReactNode } from 'react';

// Fades and lifts its content once, the first time it scrolls into view.
// Reduced-motion users get the content straight away (see .reveal in globals.css).
export default function Reveal({
  children,
  as: Tag = 'div',
  delay = 0,
  className = '',
  title,
}: {
  children: ReactNode;
  as?: ElementType;
  delay?: number;
  className?: string;
  title?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Already on screen when it mounts: show it now rather than wait on the observer.
    const r = el.getBoundingClientRect();
    if (!('IntersectionObserver' in window) || (r.top < window.innerHeight && r.bottom > 0)) { el.classList.add('is-in'); return; }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) { el.classList.add('is-in'); io.disconnect(); }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} title={title} className={`reveal ${className}`} style={delay ? ({ '--reveal-delay': `${delay}ms` } as React.CSSProperties) : undefined}>
      {children}
    </Tag>
  );
}
