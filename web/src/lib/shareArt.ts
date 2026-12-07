import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Fonts and background art for the share images (ImageResponse needs TTF bytes and
// data URLs). Every path is spelled out so the bundler ships only these files.
const ART = {
  'grave-card.jpg': () => readFile(join(process.cwd(), 'public', 'art', 'grave-card.jpg')),
  'og-bg.jpg': () => readFile(join(process.cwd(), 'public', 'art', 'og-bg.jpg')),
} as const;

type Art = keyof typeof ART;

let cache: Promise<{
  fonts: { name: string; data: Buffer; weight: 500 | 600 | 700; style: 'normal' }[];
  art: (file: Art) => Promise<string>;
}> | null = null;

export function shareArt() {
  cache ??= (async () => {
    const [c600, c700, mono] = await Promise.all([
      readFile(join(process.cwd(), 'assets', 'fonts', 'Cinzel-600.ttf')),
      readFile(join(process.cwd(), 'assets', 'fonts', 'Cinzel-700.ttf')),
      readFile(join(process.cwd(), 'assets', 'fonts', 'GeistMono-500.ttf')),
    ]);
    const images = new Map<Art, Promise<string>>();
    return {
      fonts: [
        { name: 'Cinzel', data: c600, weight: 600, style: 'normal' },
        { name: 'Cinzel', data: c700, weight: 700, style: 'normal' },
        { name: 'Geist Mono', data: mono, weight: 500, style: 'normal' },
      ],
      art: (file: Art) => {
        if (!images.has(file)) images.set(file, ART[file]().then((b) => `data:image/jpeg;base64,${b.toString('base64')}`));
        return images.get(file)!;
      },
    };
  })();
  return cache;
}
