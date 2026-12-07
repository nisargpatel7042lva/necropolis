// The Necropolis mark: a skull carved into a headstone. Shared by the site chrome
// and the server-rendered share images (ImageResponse renders plain SVG too).
const STONE = 'M10 74 V30 A22 22 0 0 1 54 30 V74';
const SKULL =
  'M32 21 C24 21 19.5 26.5 19.5 33.5 C19.5 37.6 21.4 40.4 24 42 V45.8 C24 47 25 48 26.2 48 H37.8 C39 48 40 47 40 45.8 V42 C42.6 40.4 44.5 37.6 44.5 33.5 C44.5 26.5 40 21 32 21 Z';

export const BONE = '#f3e7c9';
export const SOUL = '#6ee7b7';
export const NIGHT = '#06080a';

export function Mark({
  width = 64,
  ink = BONE,
  skull = SOUL,
  hole = NIGHT,
  fill = 'none',
  detail = width >= 48,
  className,
  title,
}: {
  width?: number;
  ink?: string;
  skull?: string;
  hole?: string;
  fill?: string;
  /** Teeth and carved lines; dropped at small sizes so the skull still reads. */
  detail?: boolean;
  className?: string;
  title?: string;
}) {
  const sw = width >= 96 ? 3.2 : width >= 48 ? 3.8 : 5;
  return (
    <svg
      width={width}
      height={width * 1.25}
      viewBox="0 0 64 80"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <path d={STONE} fill={fill} stroke={ink} strokeWidth={sw} strokeLinejoin="round" />
      <path d={SKULL} fill={skull} />
      <ellipse cx="27.2" cy="34" rx="3.4" ry="3.7" fill={hole} />
      <ellipse cx="36.8" cy="34" rx="3.4" ry="3.7" fill={hole} />
      <path d="M32 37.8 L30.3 41 H33.7 Z" fill={hole} />
      {detail && <path d="M29.3 44.6 V48 M32 44.6 V48 M34.7 44.6 V48" stroke={hole} strokeWidth="1.3" />}
      {detail && <path d="M22 56 H42 M25 63 H39" stroke={ink} strokeOpacity="0.45" strokeWidth="2.4" strokeLinecap="round" />}
      <path d="M3 74.5 H61" stroke={ink} strokeWidth={sw} strokeLinecap="round" />
    </svg>
  );
}
