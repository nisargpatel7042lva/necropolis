# Necropolis

**A graveyard of every Solana token we watched die, and a séance that tells you whether a new one will join them.**

Live: **https://solana-necropolis.vercel.app** · Demo video: _link to be added_ · Built for the CoinGecko API × Solana Long Tail hackathon (Superteam Earn, Dec 2026).

![Landing page](docs/screenshots/landing.png)

## The problem

Tens of thousands of tokens launch on Solana every day, and more than nine in ten are dead within six hours. Someone looking at a token that is minutes old has nothing to compare it to: no history, no holders data yet, no score from any tool.

Necropolis watches every new Solana pool from birth, writes down what happened to it, and uses that record to answer one question for any token: **what happened to the tokens that looked like this one at birth?**

## What you can do

1. **Hold a séance.** Paste a mint address. We find the 25 tokens in the graveyard that looked most like it in their first hour (launch value, launchpad, first-hour volume, traders and sell share) and show how each one ended. The share that died is the ghost score, and every number links back to the actual tokens.
2. **Walk the graveyard.** A 3D city with one district per launchpad (pump.fun, PumpSwap, LetsBonk, Meteora DBC and more). Each stone is a dead token. Height is the value it reached before it died, and colour is how it died: rugged, pump & dump, stillborn or slow bleed. Green lights are the few still alive.
3. **Share a warning.** Every séance has a share card for X and Telegram, and every grave link unfurls into a picture card with its score.
4. **Pay respects onchain.** Leave an "F" on a token's grave from the site or straight from X through a Blink. The count of F's per grave is read back from the chain.

![Séance result](docs/screenshots/seance.png)

## Does the score work?

We backtested it walk-forward on our own crawl: each token was scored at its birth using only tokens whose fate was already known, then compared with what actually happened. Full method and caveats: [docs/backtest.md](docs/backtest.md).

| Horizon | Tokens scored | Died | AUC, launch numbers only | **AUC, Séance+ (live)** | Safest 10% survived | Riskiest 10% survived |
|---|---|---|---|---|---|---|
| 6 hours | 23,395 | 93.0% | 0.58 | **0.77** | 28.2% | 2.4% |
| 24 hours | 7,854 | 92.1% | 0.54 | **0.78** | 32.6% | 2.3% |

What this says: launch numbers alone barely beat a coin flip, because almost every launch looks the same at birth. How the first trades went is a real signal. It is a filter, not an oracle: it reliably marks the launches that are almost certainly dead, and points to the few worth a look.

## How the CoinGecko API is used

All market data comes from the CoinGecko onchain API (GeckoTerminal endpoints), with a Pro/Analyst key.

| Endpoint | Used by | What for |
|---|---|---|
| `/onchain/networks/solana/new_pools` | crawler, every minute | Records each new pool at birth: launchpad (DEX id), launch value, liquidity, first trades. Stops paging at the first pool it has already seen. |
| `/onchain/networks/solana/pools/multi/{30 addresses}` | crawler | Rechecks every pool at +1h, +6h, +24h, +72h and +7d, 30 pools per call. A pool gone at 1h or 6h is buried and skips its later checks. |
| `/onchain/networks/solana/tokens/{mint}/info` | crawler, séance | Mint and freeze authority, holder concentration, socials. The crawler asks only for tokens that still have $1k+ liquidity at 1h. |
| `/onchain/networks/solana/tokens/{mint}/pools` | séance | The pasted token's current numbers, to place it among its lookalikes. |

Keeping usage sensible:

- The crawler is capped at 30 calls a minute with the key and averages about 10–15.
- On the site, a séance costs at most 2 calls. Results are held in a shared server cache (`'use cache: remote'`, 60 s for prices, 5 min for token info), so repeat séances, the Blink and the share image for the same token make no further calls.
- Without a key, the code falls back to the free public GeckoTerminal API (CoinGecko's keyless onchain API) at a lower rate.

From four days of crawling (4–8 Dec 2026): **36,192** pool launches watched, **30,327** buried.

## How Solana is used

- **Solana Actions and Blinks.** `actions.json` maps the site's own URLs to Actions, so pasting a grave or séance link on X unfurls into a Blink:
  - `/api/actions/seance`: run a séance from inside X.
  - `/api/actions/grave/[mint]`: see a grave's verdict and pay respects in one click.
- **Pay respects is an onchain transaction.** It is an SPL Memo (`F. Necropolis: respects paid to …`) that also references the grave's address, the same read-only reference trick Solana Pay uses. There is no program and no database: the F count for a token is `getSignaturesForAddress` on its grave address. The server checks that a transaction is a real respects transaction before relaying it, and only counts confirmed ones.
- **Wallets.** Wallet Standard wallets on desktop, and Mobile Wallet Adapter on Android.
- **Onchain data.** Every token, pool and launchpad in the graveyard is a Solana mainnet asset, read through CoinGecko's Solana onchain endpoints.

Pay respects runs on **devnet** by default (`SOLANA_CLUSTER`), so trying it costs nothing.

![Graveyard](docs/screenshots/graveyard.jpg)

## Run it yourself

You need Node 20 or newer. No API key is needed to try it: the repo ships a corpus built from our crawl, and live lookups fall back to the free public GeckoTerminal API, CoinGecko's keyless onchain API.

```bash
git clone https://github.com/nisargpatel7042lva/necropolis.git
cd necropolis/web
cp .env.example .env.local     # optional: add CG_API_KEY for the keyed API
npm install
npm run dev                    # http://localhost:3000
```

Try `/seance`, `/city`, and a grave at `/grave/<mint>`. To test a Blink, open `http://localhost:3000/api/actions/seance` or use [dial.to](https://dial.to) with the deployed URL.

To crawl and rebuild the data yourself (run from the repo root, with `CG_API_KEY` in `.env`):

```bash
node --env-file=.env crawler/crawl.mjs   # leave running; writes data/*.ndjson
node scripts/build-data.mjs              # data -> web/corpus/corpus.json + web/public/necropolis.json
node scripts/backtest.mjs 6h             # or 1h, 24h; writes data/backtest-<h>.json
```

### How new graves reach the live site

The live crawler runs with `--publish`. Every 2 hours it rebuilds the graveyard and pushes it to this repo's [`data` branch](../../tree/data) (`scripts/publish-data.mjs`). The site reads the newest copy from there: the server checks for a new corpus every 10 minutes, and the browser loads the newest graveyard on each visit. A token that dies today gets its tombstone within a few hours, with no redeploy. If the `data` branch can't be reached, the site uses the copy bundled with the deploy.

The `data` branch is always a single commit that gets overwritten, so the repo doesn't grow with every rebuild.

## Repo layout

| Path | What it is |
|---|---|
| `crawler/crawl.mjs` | The crawler: births, rechecks, token info, rate limiting |
| `scripts/build-data.mjs` | Turns the crawl into the corpus, the death rules and the causes of death |
| `scripts/backtest.mjs` | Walk-forward backtest of the ghost score |
| `web/src/lib/seance.ts` | Séance+: nearest neighbours and the ghost score |
| `web/src/lib/coingecko.ts` | API client with a shared cache |
| `web/src/lib/solana.ts`, `web/src/app/api/actions` | Pay respects, the respects count, Solana Actions |
| `web/src/components/CityScene.tsx` | The 3D graveyard (three.js) |

## Credits

Market data from [CoinGecko API](https://www.coingecko.com/en/api). This is not financial advice: the score describes what happened to similar tokens, not what will happen to this one.
