import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Fonts and background art for the share images (ImageResponse needs TTF bytes
// and data URLs). Read once per server instance.
const root = process.cwd();
const read = (p: string) => readFile(join(root, p));

let cache: Promise<{
  fonts: { name: string; data: Buffer; weight: 600 | 700 | 500; style: 'normal' }[];
  art: (file: string) => Promise<string>;
}> | null = null;

export function shareArt() {
  cache ??= (async () => {
    const [c600, c700, mono] = await Promise.all([
      read('assets/fonts/Cinzel-600.ttf'),
      read('assets/fonts/Cinzel-700.ttf'),
      read('assets/fonts/GeistMono-500.ttf'),
    ]);
    const images = new Map<string, Promise<string>>();
    return {
      fonts: [
        { name: 'Cinzel', data: c600, weight: 600, style: 'normal' },
        { name: 'Cinzel', data: c700, weight: 700, style: 'normal' },
        { name: 'Geist Mono', data: mono, weight: 500, style: 'normal' },
      ],
      art: (file: string) => {
        if (!images.has(file)) {
          images.set(file, read(`public/art/${file}`).then((b) => `data:image/jpeg;base64,${b.toString('base64')}`));
        }
        return images.get(file)!;
      },
    };
  })();
  return cache;
}
