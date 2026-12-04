# Necropolis: plan

A city of every Solana token that died, and a séance that tells you whether a new token looks like it will join them.
Long Tail hackathon (CoinGecko API × Superteam). Build window 1–15 Dec 2026, results 22 Dec.

## What we learned from the API spike (4 Dec)

- Public onchain API (no key): `new_pools` gives ~200 of the newest Solana pools (10 pages × 20), which is only about 10 minutes of launches. The limit is about 30 calls a minute, and we hit a 429 on page 11.
- Launchpads appear as DEX ids: `pump-fun`, `pumpswap`, `letsbonk-fun`, `bags-fm`, `moonit`, `moonshot`, `heaven`, `raydium-launchlab`, `meteora-dbc`. So survival can be broken down by launchpad.
- Token info returns `mint_authority`, `freeze_authority`, `is_honeypot`, `developer_holding_percentage`, `holders.count`, `holders.distribution_percentage`, socials and `gt_score`. Brand-new tokens come back mostly empty (holders null, score null).
- Public `trades` returned 404 for a pool that was a few minutes old.
- **To backfill corpses we need the Analyst key.** The megafilter for pools (`/onchain/pools/megafilter`) takes `networks=solana`, `dexes=`, `pool_created_hour_min/max`, `reserve_in_usd_max`, `h24_volume_usd_max`, `tx_count_max` and `sort=pool_created_at_desc`, which is exactly the query "pools 7–30 days old with almost no liquidity or volume left". OHLCV, trades and the historical holders chart then give each corpse's life story.

## Data pipeline

1. **Live crawler** (`crawler/crawl.mjs`, running now): records every new Solana pool at birth, along with its token's security info, then rechecks it at +1h, +6h, +24h, +72h and +7d. Output goes to `data/*.ndjson`. This gives us real births and deaths that we watched happen.
2. **Backfill** (once the key arrives): megafilter sweeps over pool age windows give thousands of older corpses. For each one we pull pool OHLCV (to get peak, lifespan and how it died) and token info.
3. **Build step**: aggregate the data into `necropolis.json` (corpses, survival curves, feature vectors), which the frontend loads.

## Definition of death

A pool is dead at a checkpoint at or after 24h when its reserve is under $1k, 24h volume is under $100, and price is down more than 90% from its peak. Lifespan runs from the pool's creation to the last candle with real volume.

Cause of death, derived from OHLCV and trades:
- **Rug**: liquidity pulled in a single event.
- **Slow bleed**: steady sells and no new buyers.
- **Stillborn**: never traded past its first hour.
- **Pump & dump**: more than 5x up, then more than 95% down within hours.

## Ghost score

Features taken at birth or within the first hour: launchpad, mint and freeze authority, dev holding %, top-10 holder %, whether it has socials, initial reserve, the buy/sell ratio and unique traders in the first hour, holder growth, and whether the ticker copies one that already died.

The model is k-nearest neighbours over the corpus. The ghost score is the share of the k nearest tokens that died within 24h or 7 days. Every verdict links to the actual neighbours and their data, so nothing is invented and the explanation comes for free.

## Product

1. **The city**, built with three.js / react-three-fiber. Each district is a launchpad. Each tombstone is a dead token, with height set by peak FDV and glow by how recently it died. Clicking a tombstone opens an epitaph card written from data, with a sparkline.
2. **Séance**: paste a mint address and get a ghost score, the 5 corpses it most resembles, and a verdict in plain language.
3. **Survival curves**: what share of tokens from each launchpad still has liquidity after 1h, 24h and 7d.
4. **Daily obituaries**: an auto-generated page or X thread of the day's most notable deaths.
5. **Solana**:
   - The Séance as a Blink (Solana Action), so anyone can check a token from inside X.
   - "Pay respects": a memo transaction that writes an onchain F to a token's grave, so the count of F's per grave is public.
   - The client wallet can also check the user's own holdings against the graveyard.

## Track

Analytics, Data & Media is the primary pick. That track asks whether the insight is original and whether people would share it. The Séance also fits Consumer.

## Rules to remember

- Public repo, demo video of 3 minutes or less, README with "How CoinGecko API is used" and "How Solana is used", 2–4 screenshots, `.env.example`.
- Credit CoinGecko wherever its data is shown. Never commit the API key.
- Claim the Analyst key by 12 Dec: https://tally.so/r/4arjxO
