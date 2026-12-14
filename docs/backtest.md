# Does the ghost score work? A backtest

Run it yourself: `node scripts/backtest.mjs 6h` (or `1h`, `24h`). Results land in `data/backtest-<horizon>.json`.

## Method

- **Walk-forward, no peeking.** Each token is scored at the moment it was born, using only tokens whose fate was already known at that moment. The graveyard grows as time passes, the same way the live site's does.
- **Fate** uses the same death rule as the graveyard: the pool vanished, or nobody traded it for an hour and its value fell back to launch level, or to under 20% of its peak.
- **A token only counts once its horizon check exists.** An earlier version let early deaths in sooner. That filled the graveyard with corpses before any survivor was known, and filled the test set with tokens that were picked for having died. It produced an AUC below 0.5. Fixed.
- **Data:** 64,660 Solana token launches crawled from the CoinGecko onchain API, 4–12 Dec 2026. The crawler was down on 5 Dec, from the evening of 7 Dec to the evening of 8 Dec, and from 05:13 UTC on 13 Dec (the PC slept). Only the first pool of a new token counts: pools of established tokens (launch value above $5M, or a token other pools are quoted in) and later pools of a token already recorded are dropped (`scripts/launches.mjs`). An earlier run counted them, which put old tokens such as BONK in the graveyard.
- **k = 25** nearest neighbours. The Séance+ weights were set by hand once, before the first run, and were not changed after seeing results. The 7 Dec run (13,602 tokens) and this rerun on 1.7× the data agree.

## Results at 6 hours (55,728 tokens scored, born 4 Dec 14:36 → 12 Dec 12:52 UTC)

91.9% of tokens were dead within 6 hours. That is the bar.

| Scorer | What it looks at | AUC | Brier |
|---|---|---|---|
| Base rate | nothing about the token | 0.47 | 0.075 |
| Launchpad rate | launchpad only | 0.52 | 0.073 |
| Séance | launch FDV + launchpad | 0.53 | 0.077 |
| **Séance+ (live)** | + first-hour volume, traders, sell share | **0.77** | **0.064** |

How many survived 6h, safest vs riskiest tenth of tokens:

| | Safest 10% | Riskiest 10% | Everyone |
|---|---|---|---|
| Séance | 12.3% | 10.5% | 8.1% |
| Séance+ | **32.1%** | **2.2%** | 8.1% |

Séance+ calibration (when it said X%, how many died):

| Score | Tokens | Died |
|---|---|---|
| under 60% | 1,432 | 41.2% |
| 60–80% | 3,300 | 74.7% |
| 80–90% | 9,475 | 88.0% |
| 90–96% | 7,714 | 92.6% |
| 96–100% | 33,807 | 96.6% |

## Results at 24 hours (46,380 tokens scored, born 6 Dec 07:39 → 11 Dec 16:25 UTC)

93.3% were dead within a day. Séance+ AUC **0.79** (Séance 0.49, launchpad alone 0.54). The safest tenth by Séance+ survived 24h **29.8%** of the time, the riskiest tenth **2.0%**, against 6.7% overall.

## Results at 1 hour (61,917 tokens scored)

41.2% died within the hour. Séance AUC 0.56, Séance+ 0.63. With Séance+, 71.6% of the safest tenth survived the hour, against 15.9% of the riskiest tenth.

## What this says

1. **Launch numbers alone do not beat a coin flip (AUC 0.49–0.54).** Almost every launch looks the same at birth.
2. **How the first trades went makes it a real signal (AUC 0.77 at 6h, 0.79 at 24h).** The riskiest tenth by Séance+ survived only about 2% of the time at both horizons. The safest tenth survived four times the base rate.
3. **It is a filter, not an oracle.** Even the "safest" tokens mostly die. The honest pitch: it reliably tells you which launches are almost certainly dead, and points you to the few worth a look.

## Caveats

- **Eight days of data with gaps.** The 24h test only covers launches born 6–11 Dec, the window where a 24h fate is known and older 24h fates exist to compare against.
- **The Séance+ weights were picked once, by hand, before the run.** They were not tuned on this data. Tuning them would need a separate hold-out day.
- **Time mismatch.** The live séance reads a token's current numbers. The backtest scores at birth. For a token minutes old they match. For an old token the live score compares its present against other tokens' births.
- **Holder data** (creator %, top-10 %) exists for only 13 tokens, so it is not in either model.

Data: CoinGecko API (onchain / GeckoTerminal endpoints).
