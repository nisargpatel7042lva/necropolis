// Small line icons, drawn to one 20px grid so they sit evenly inside buttons.
type P = { className?: string };
const base = { width: 18, height: 18, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

export const ShareIcon = ({ className }: P) => (
  <svg {...base} className={className}><path d="M10 3v10M6.5 6.5 10 3l3.5 3.5" /><path d="M5 10.5V15a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-4.5" /></svg>
);
export const LinkIcon = ({ className }: P) => (
  <svg {...base} className={className}><path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.3-2.3a3 3 0 0 0-4.2-4.2l-.9.9" /><path d="M11.5 8.5a3 3 0 0 0-4.2 0L5 10.8A3 3 0 0 0 9.2 15l.9-.9" /></svg>
);
export const CheckIcon = ({ className }: P) => (
  <svg {...base} className={className}><path d="m4.5 10.5 3.5 3.5 7.5-8" /></svg>
);
export const AlertIcon = ({ className }: P) => (
  <svg {...base} className={className}><path d="M10 3.5 2.8 16h14.4L10 3.5Z" /><path d="M10 8.5v3.2M10 14h.01" /></svg>
);
export const ArrowIcon = ({ className }: P) => (
  <svg {...base} className={className}><path d="M4 10h12M11.5 5.5 16 10l-4.5 4.5" /></svg>
);
export const ExternalIcon = ({ className }: P) => (
  <svg {...base} width={15} height={15} className={className}><path d="M11 4h5v5M16 4l-7 7" /><path d="M14 11.5V15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 4 15V7.5A1.5 1.5 0 0 1 5.5 6H9" /></svg>
);
export const XLogo = ({ className }: P) => (
  <svg width={16} height={16} viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
    <path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.65l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23Zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64Z" />
  </svg>
);
export const TelegramLogo = ({ className }: P) => (
  <svg width={16} height={16} viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
    <path d="M21.9 4.3 18.7 19.4c-.2 1-.9 1.3-1.7.8l-4.8-3.5-2.3 2.2c-.3.3-.5.5-1 .5l.3-4.9 8.9-8c.4-.3-.1-.5-.6-.2L6.5 13.2 1.8 11.7c-1-.3-1-1 .2-1.5L20.6 3c.9-.3 1.6.2 1.3 1.3Z" />
  </svg>
);
