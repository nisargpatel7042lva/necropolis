// Rebuilds the graveyard from the crawl and publishes it to this repo's `data` branch,
// which the live site reads (raw.githubusercontent.com/<repo>/data/...). New graves
// show up on the site without a redeploy.
//
//   node scripts/publish-data.mjs
//
// The `data` branch is always a single commit, amended and force-pushed each time,
// so the repo does not grow with every rebuild. main is never touched.
// The crawler runs this every 2 hours when started with --publish.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(root, '.publish'); // a small separate git repo, gitignored in main
const git = (...args) => execFileSync('git', args, { cwd: PUB, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();

fs.mkdirSync(PUB, { recursive: true });
if (!fs.existsSync(path.join(PUB, '.git'))) {
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: root }).toString().trim();
  git('init', '-q', '-b', 'data');
  git('remote', 'add', 'origin', remote);
}

const built = spawnSync(process.execPath, [path.join(root, 'scripts', 'build-data.mjs')], {
  env: { ...process.env, BUILD_OUT: PUB },
  stdio: 'inherit',
});
if (built.status !== 0) process.exit(built.status ?? 1);

// The full corpus is ~17 MB of JSON; gzipped it is a few MB for the site to fetch.
const raw = fs.readFileSync(path.join(PUB, 'corpus.json'));
fs.writeFileSync(path.join(PUB, 'corpus.json.gz'), zlib.gzipSync(raw, { level: 9 }));
fs.unlinkSync(path.join(PUB, 'corpus.json'));
const { generated_at, totals } = JSON.parse(raw);
fs.writeFileSync(path.join(PUB, 'meta.json'), JSON.stringify({ generated_at, ...totals }, null, 2));
fs.writeFileSync(path.join(PUB, 'README.md'),
  '# Necropolis data\n\nRebuilt from the crawl every 2 hours by `scripts/publish-data.mjs` on `main`. The live site reads these files. This branch is overwritten each time.\n');

git('add', '-A');
const hasCommit = spawnSync('git', ['rev-parse', '--verify', '-q', 'HEAD'], { cwd: PUB }).status === 0;
git('commit', '-q', ...(hasCommit ? ['--amend'] : []), '-m', `Graveyard data, ${generated_at.slice(0, 16).replace('T', ' ')} UTC`);
git('push', '-q', '-f', 'origin', 'HEAD:data');

const kb = (f) => Math.round(fs.statSync(path.join(PUB, f)).size / 1024);
console.log(`published: ${totals.births} births, ${totals.corpses} buried (corpus.json.gz ${kb('corpus.json.gz')} KB, necropolis.json ${kb('necropolis.json')} KB)`);
