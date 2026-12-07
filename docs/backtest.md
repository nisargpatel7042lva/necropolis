# Does the ghost score work? A backtest

Run it yourself: `node scripts/backtest.mjs 6h` (or `1h`). Results land in `data/backtest-<horizon>.json`.

## Method

- **Walk-forward, no peeking.** Each token is scored at the moment it was born, using only tokens whose fate was already known at that moment. The graveyard grows as time passes, the same way the live site's does.
- **Fate** uses the same death rule as the graveyard: the pool vanished, or nobody traded it for an hour and its value fell back to launch level, or to under 20% of its peak.
- **A token only counts once its horizon check exists.** An earlier version let early deaths in sooner. That filled the graveyard with corpses before any survivor was known, and filled the test set with tokens that were picked for having died. It produced an AUC below 0.5. Fixed.
- **Data:** 23,360 Solana pool launches crawled from the CoinGecko onchain API, 4–7 Dec 2026. The crawler was down on 5 Dec.

## Results at 6 hours (13,602 tokens scored, born 4 Dec 14:36 → 6 Dec 14:37 UTC)

92.7% of tokens were dead within 6 hours. That is the bar.

| Scorer | What it looks at | AUC | Brier |
|---|---|---|---|
| Base rate | nothing about the token | 0.44 | 0.068 |
| Launchpad rate | launchpad only | 0.53 | 0.066 |
| **Séance (live today)** | launch FDV + launchpad | **0.56** | 0.068 |
| **Séance+** | + first-hour volume, traders, sell share | **0.77** | 0.059 |

Lift, safest vs riskiest tenth of tokens (how many survived 6h):

| | Safest 10% | Riskiest 10% | Everyone |
|---|---|---|---|
| Séance | 14.0% | 9.3% | 7.3% |
| Séance+ | **28.9%** | **2.3%** | 7.3% |

Séance+ calibration (when it said X%, how many died):

| Score | Tokens | Died |
|---|---|---|
| under 60% | 181 | 29.8% |
| 60–80% | 841 | 73.2% |
| 80–90% | 2,156 | 88.0% |
| 90–96% | 1,807 | 92.8% |
| 96–100% | 8,617 | 97.1% |

## Results at 1 hour (21,135 tokens scored)

39.8% died within the hour. Séance AUC 0.55, Séance+ 0.61. With Séance+, 70.6% of the safest tenth survived the hour, against 19.1% of the riskiest tenth.

## What this says

1. **The live séance barely beats a coin flip at ranking tokens (AUC 0.56).** Launch price and launchpad alone say little, because almost every launch looks the same at birth.
2. **Adding how the first trades went makes it a real signal (AUC 0.77).** The riskiest tenth by Séance+ survived 6h only 2.3% of the time. The safest tenth survived 28.9% of the time, four times the base rate.
3. **It is a filter, not an oracle.** Even the "safest" tokens mostly die. The honest pitch: it reliably tells you which launches are almost certainly dead, and points you to the few worth a look.

## Caveats

- **Three days of data, two of them usable.** 24h fates are known only for 4 Dec launches, and nothing older exists to score them against, so a 24h backtest has to wait until the 6 Dec launches reach their 24h check.
- **The Séance+ weights were picked once, by hand, before the run.** They were not tuned on this data. Tuning them would need a separate hold-out day.
- **Time mismatch.** The live séance reads a token's current numbers. The backtest scores at birth. For a token minutes old they match. For an old token the live score compares its present against other tokens' births.
- **Holder data** (creator %, top-10 %) exists for only 13 tokens, so it is not in either model.

Data: CoinGecko API (onchain / GeckoTerminal endpoints).
