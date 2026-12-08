# Does the ghost score work? A backtest

Run it yourself: `node scripts/backtest.mjs 6h` (or `1h`, `24h`). Results land in `data/backtest-<horizon>.json`.

## Method

- **Walk-forward, no peeking.** Each token is scored at the moment it was born, using only tokens whose fate was already known at that moment. The graveyard grows as time passes, the same way the live site's does.
- **Fate** uses the same death rule as the graveyard: the pool vanished, or nobody traded it for an hour and its value fell back to launch level, or to under 20% of its peak.
- **A token only counts once its horizon check exists.** An earlier version let early deaths in sooner. That filled the graveyard with corpses before any survivor was known, and filled the test set with tokens that were picked for having died. It produced an AUC below 0.5. Fixed.
- **Data:** 36,192 Solana pool launches crawled from the CoinGecko onchain API, 4–8 Dec 2026. The crawler was down on 5 Dec and again from the evening of 7 Dec to the evening of 8 Dec.
- **k = 25** nearest neighbours. The Séance+ weights were set by hand once, before the first run, and were not changed after seeing results. The 7 Dec run (13,602 tokens) and this rerun on 1.7× the data agree.

## Results at 6 hours (23,395 tokens scored, born 4 Dec 14:36 → 7 Dec 11:17 UTC)

93% of tokens were dead within 6 hours. That is the bar.

| Scorer | What it looks at | AUC | Brier |
|---|---|---|---|
| Base rate | nothing about the token | 0.46 | 0.066 |
| Launchpad rate | launchpad only | 0.54 | 0.063 |
| Séance | launch FDV + launchpad | 0.58 | 0.065 |
| **Séance+ (live)** | + first-hour volume, traders, sell share | **0.77** | **0.057** |

How many survived 6h, safest vs riskiest tenth of tokens:

| | Safest 10% | Riskiest 10% | Everyone |
|---|---|---|---|
| Séance | 14.0% | 5.0% | 7.0% |
| Séance+ | **28.2%** | **2.4%** | 7.0% |

Séance+ calibration (when it said X%, how many died):

| Score | Tokens | Died |
|---|---|---|
| under 60% | 306 | 30.7% |
| 60–80% | 1,374 | 74.4% |
| 80–90% | 3,704 | 88.3% |
| 90–96% | 3,043 | 93.1% |
| 96–100% | 14,968 | 97.1% |

## Results at 24 hours (7,854 tokens scored, born 6 Dec 07:39 → 14:37 UTC)

92.1% were dead within a day. Séance+ AUC **0.78** (Séance 0.54, launchpad alone 0.58). The safest tenth by Séance+ survived 24h **32.6%** of the time, the riskiest tenth **2.3%**, against 7.9% overall.

## Results at 1 hour (32,295 tokens scored)

39.9% died within the hour. Séance AUC 0.56, Séance+ 0.63. With Séance+, 70.9% of the safest tenth survived the hour, against 16.3% of the riskiest tenth.

## What this says

1. **Launch numbers alone barely beat a coin flip (AUC 0.54–0.58).** Almost every launch looks the same at birth.
2. **How the first trades went makes it a real signal (AUC 0.77 at 6h, 0.78 at 24h).** The riskiest tenth by Séance+ survived only about 2% of the time at both horizons. The safest tenth survived four times the base rate.
3. **It is a filter, not an oracle.** Even the "safest" tokens mostly die. The honest pitch: it reliably tells you which launches are almost certainly dead, and points you to the few worth a look.

## Caveats

- **Four days of data with gaps.** The 24h test covers only seven hours of 6 Dec launches: that is the window where a 24h fate is known and older 24h fates exist to compare against. Treat it as a second look, not a separate proof.
- **The Séance+ weights were picked once, by hand, before the run.** They were not tuned on this data. Tuning them would need a separate hold-out day.
- **Time mismatch.** The live séance reads a token's current numbers. The backtest scores at birth. For a token minutes old they match. For an old token the live score compares its present against other tokens' births.
- **Holder data** (creator %, top-10 %) exists for only 13 tokens, so it is not in either model.

Data: CoinGecko API (onchain / GeckoTerminal endpoints).
