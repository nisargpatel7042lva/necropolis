# Necropolis

**A graveyard of every Solana token we watched die, and a séance that tells you whether a new one will join them.**

**Live:** https://solana-necropolis.vercel.app · **Demo video:** [2:38 on X](https://x.com/NisargPatel5563/status/2131721388604240380) · **Track:** Long Tail, Analytics, Data & Media (Coingecko API × Superteam, Dec 2026)

![Landing page](docs/screenshots/landing.png)

**Contents:** [The problem](#the-problem) · [What you can do](#what-you-can-do) · [How it works](#how-it-works) · [A token's life](#a-tokens-life) · [The séance](#the-séance) · [Does the score work?](#does-the-score-work) · [How Coingecko API is used](#how-coingecko-api-is-used) · [How Solana is used](#how-solana-is-used) · [Run it yourself](#run-it-yourself) · [Repo layout](#repo-layout)

## The problem

Tens of thousands of tokens launch on Solana every day. We watched 64,000 of them from birth, and **92% were dead within six hours**. Someone looking at a token that is minutes old has nothing to judge it by: no history, no holder data yet, no score from any tool.

Necropolis records every new Solana pool at birth, checks on it again and again, and buries the ones that die. That record answers one question for any token: **what happened to the tokens that looked like this one at birth?**

It is for people who trade new launches on pump.fun, PumpSwap, LetsBonk, Meteora and the rest, and who have to decide in the first hour.

## What you can do

| | |
|---|---|
| **Hold a séance** | Paste a mint address. We find the 25 tokens in the graveyard that looked most like it in their first minutes and show how each one ended. The share that died is the ghost score. Next to it: how sure the score is, the token's live price chart, its warning signs, how long launches on its launchpad last, and every one of the 25 lookalikes with the numbers they were matched on. |
| **Walk the graveyard** | A 3D city with one district per launchpad. Each stone is a dead token. Its height is the value it reached before it died, and its colour is how it died. Green lights are the few still alive. Click a stone to read its epitaph. Devices that can't draw 3D get a flat graveyard with the same stones. |
| **Share a warning** | A séance link unfolds on X, Telegram and Discord into a card with the token's name and ghost score. On X it can also unfold into a Blink, where people can run a séance or pay respects. |
| **Pay respects onchain** | Leave an "F" on a token's grave, from the site or straight from X through a Blink. The count of F's per grave is read back from the chain. |

![Séance result](docs/screenshots/seance.png)

## How it works

```mermaid
flowchart TB
    CG[("Coingecko API<br/>Solana onchain endpoints")]

    subgraph Crawler["Crawler, runs nonstop"]
        direction LR
        P["Poll new pools<br/>every minute"]
        C["Recheck each pool<br/>+1h +6h +24h +72h +7d"]
        I["Token info for<br/>survivors at 1h"]
    end

    D[("data/*.ndjson")]

    subgraph Build["Every 2 hours"]
        direction LR
        B["build-data<br/>death rule, cause of death"] --> PUB["publish-data<br/>push to the data branch"]
    end

    subgraph Site["solana-necropolis.vercel.app"]
        direction LR
        G["Graveyard<br/>3D city"]
        S["Séance<br/>25 nearest lookalikes"]
        BL["Solana Actions<br/>and Blinks"]
    end

    CG --> Crawler
    Crawler --> D --> Build
    PUB -- "corpus.json.gz, necropolis.json" --> Site
    CG -- "2 calls per séance, shared cache" --> S
    Site --> U(["People on the web and on X"])
    BL --> SOL[("Solana<br/>memo transactions")]
```

1. **The crawler** watches every new Solana pool through the Coingecko API and checks on each one at fixed ages.
2. **Every 2 hours** the crawl is turned into a graveyard: who died, when, and how. It is pushed to this repo's [`data` branch](../../tree/data), and the site picks it up within 10 minutes, with no redeploy. That branch is always a single commit that gets overwritten, so the repo does not grow.
3. **The site** reads that graveyard. The séance adds two live Coingecko calls for the token you paste.

## A token's life

```mermaid
flowchart LR
    Born(["Pool created"]) --> H1{"Check at 1h"}
    H1 -- "pool gone" --> Vanished["Buried:<br/>vanished"]
    H1 -- "trading" --> H6{"Check at 6h"}
    H6 -- "dead" --> Grave["Buried,<br/>cause decided"]
    H6 -- "alive" --> Late{"Checks at<br/>24h, 72h, 7d"}
    Late -- "dead" --> Grave
    Late -- "alive at 7d" --> Survivor(["Survivor"])
```

**Dead** means nobody traded it in the last hour (under $10 of volume) and its value has sunk: liquidity under $1,000, or value back at its launch level, or less than 20% of its peak. A pool that disappears is dead too. Once a token is dead it stays buried.

**How it died** is decided from what the checks saw:

| Cause | Rule |
|---|---|
| Vanished | The pool no longer exists |
| Rugged | Liquidity fell below 10% of its peak |
| Pump & dump | It reached more than 3× its launch value before dying |
| Stillborn | It never got above 1.5× its launch value |
| Slow bleed | Anything else: it grew a little, then faded |

## The séance

```mermaid
sequenceDiagram
    actor You
    participant Site as Necropolis
    participant CG as Coingecko API
    participant Corpus as Graveyard corpus

    You->>Site: Paste a mint address
    Site->>CG: Token's pools (cached 60 s)
    Site->>CG: Token info (cached 5 min)
    CG-->>Site: Value, liquidity, first trades, holders
    Site->>Corpus: Tokens whose 6-hour fate is known
    Corpus-->>Site: 25 nearest lookalikes at birth
    Site-->>You: Ghost score, causes, relatives, live chart, warnings
```

**Séance+**, the matching model, is k-nearest-neighbours with k = 25. It compares tokens on:

- launch value (log scale);
- launchpad;
- first-hour volume and number of traders;
- share of trades that were sells;
- creator holding %, when both tokens have it.

The **ghost score** is the share of those 25 lookalikes that died within 6 hours. Nothing is invented: every lookalike is a real token you can click through to.

## Does the score work?

We backtested it walk-forward on our own crawl: each token was scored at its birth, using only tokens whose fate was already known at that moment, and then compared with what actually happened. Full method and caveats: [docs/backtest.md](docs/backtest.md).

| Horizon | Tokens scored | Died | AUC, launch numbers only | **AUC, Séance+ (live)** | Safest 10% survived | Riskiest 10% survived |
|---|---|---|---|---|---|---|
| 6 hours | 55,728 | 91.9% | 0.53 | **0.77** | 32.1% | 2.2% |
| 24 hours | 46,380 | 93.3% | 0.49 | **0.79** | 29.8% | 2.0% |

Launch numbers alone barely beat a coin flip, because almost every launch looks the same at birth. How the first trades went is a real signal. It is a filter, not an oracle: it reliably marks the launches that are almost certainly dead, and points to the few worth a look.

### How sure is a score?

Every séance shows its limits next to the number, not in a footnote:

- **Range.** The score again with 15 and 50 lookalikes. Matching is stable: widening the neighbourhood by 10% moves the score by about 1 point (5 at worst in 1 of 10 tokens).
- **Match.** How alike the 25 really are, from the distance to the 25th against the usual spread: close, fair or loose.
- **Track record.** What happened in the backtest to past launches that scored in the same band, for example "of 7,714 launches scored 90–96%, 93% died".
- **How the token was read.** Our lookalikes were recorded about a minute after launch, so the séance says how fair the comparison is:

| Reading | When | What the séance does |
|---|---|---|
| Recorded | We watched this token launch | Compares it on its own numbers from launch, exactly as the backtest did, at any age. If it already died, it says so and how. |
| Fresh | Under 15 minutes old | Compares its live numbers. This is where the score is sharpest. |
| Too new | Fewer than 5 trades | Its trading says nothing yet, so it matches on launch value and launchpad only, shows that weaker model's track record, and asks you to come back in a few minutes. |
| Older | 15 minutes to 6 hours | Compares its live numbers with lookalikes' first minutes, and labels the score a rough guide. |
| Outlived | Over 6 hours old | Says it has already outlived the window the score is about, and that the score shows how tokens that launched like it fared. |

**Limits, stated plainly:** the crawl started on 4 Dec 2026, so it covers days of launches, not months; there is no 7-day survival point yet; a low score is not a green light, since most launches die anyway; and the score says what happened to similar tokens, not what this one will do.

### How long launches last

The landing page and every séance show a survival curve by launchpad: the share of launches still trading at 1h, 6h, 24h and 72h. It is a running product of each check's survival (Kaplan-Meier style), so launches too young for a check, or missed by the crawler, don't skew it. Across all launches: 58% are alive at 1 hour, about 7% at 6 hours, and the few that pass 6 hours mostly keep going.

## How Coingecko API is used

All market data comes from the Coingecko API's Solana onchain endpoints, using the Analyst key. The data is the product: every grave, every cause of death and every séance is built from it.

| Endpoint | Used by | What for |
|---|---|---|
| `/onchain/networks/solana/new_pools` | crawler, every minute | Records each new pool at birth: launchpad (DEX id), launch value, liquidity, first trades. Stops paging at the first pool it has already seen. |
| `/onchain/networks/solana/pools/multi/{addresses}` | crawler | Rechecks every pool at +1h, +6h, +24h, +72h and +7d, 30 pools per call. A pool gone at 1h or 6h is buried and skips its later checks. |
| `/onchain/networks/solana/tokens/{mint}/info` | crawler, séance | Mint and freeze authority, holder concentration, socials, and the Coingecko coin id for listed tokens. The crawler asks only for tokens that still have $1k+ liquidity at 1h. |
| `/onchain/networks/solana/tokens/{mint}/pools` | séance | The pasted token's current numbers, to place it among its lookalikes. |

**Keeping usage sensible:**

- The crawler is capped at 30 calls a minute and averages about 10–15.
- A séance costs at most 2 calls. Results sit in a shared server cache (`'use cache: remote'`: 60 s for prices, 5 min for token info), so repeat séances, the Blink and the share image for the same token make no further calls.
- The price chart is GeckoTerminal's embed, which loads in the visitor's browser and costs no calls.

**Attribution:** every block of Coingecko data on the site carries a "Powered by Coingecko API" link, placed next to the data as the [attribution guide](https://brand.coingecko.com/resources/attribution-guide) asks. The chart carries GeckoTerminal's own credit.

From the crawl (4–12 Dec 2026): **64,000+** launches watched, **60,000** buried. Only first pools of new tokens count: established tokens that get a fresh pool, and a token's second pool after it moves from its launchpad to a DEX, are left out.

## How Solana is used

```mermaid
sequenceDiagram
    actor You
    participant Client as Site or Blink on X
    participant Action as Necropolis Actions API
    participant Wallet
    participant Solana

    You->>Client: Pay respects to a grave
    Client->>Action: POST with your wallet address
    Action-->>Client: Unsigned transaction: SPL Memo "F" plus the grave's address
    Client->>Wallet: Ask to sign
    alt On the site
        Wallet-->>Client: Signed transaction
        Client->>Action: Relay it (/api/send)
        Action->>Action: Check it is a real respects transaction
        Action->>Solana: Send and confirm
    else In a Blink
        Wallet->>Solana: Wallet sends it
    end
    Client->>Action: Follow-up action: respects paid
    Action-->>Client: Updated F count
    Note over Action,Solana: F count per grave = getSignaturesForAddress(grave address)
```

- **Solana Actions and Blinks.** `actions.json` maps the site's own URLs to Actions, so pasting a grave or séance link on X unfolds into a Blink:
  - `/api/actions/seance`: run a séance from inside X;
  - `/api/actions/grave/[mint]`: see a grave's verdict and pay respects in one click.
- **Pay respects is an onchain transaction.** It is an SPL Memo (`F. Necropolis: respects paid to …`) that also references the grave's address, the same read-only reference trick Solana Pay uses. There is no program and no database: a token's F count is `getSignaturesForAddress` on its grave address. On the site, the server relays only transactions that pass the respects check, and counts only confirmed ones.
- **Wallets.** Wallet Standard wallets on desktop, and Mobile Wallet Adapter on Android.
- **Onchain data.** Every token, pool and launchpad in the graveyard is a Solana mainnet asset, read through Coingecko's Solana onchain endpoints.

Pay respects runs on **devnet** by default (`SOLANA_CLUSTER`), so trying it costs nothing.

![Graveyard](docs/screenshots/graveyard.jpg)

## Run it yourself

You need Node 20 or newer. No API key is needed to try it: the site reads the published graveyard, and live lookups fall back to the free public GeckoTerminal API, Coingecko's keyless onchain API.

```bash
git clone https://github.com/nisargpatel7042lva/necropolis.git
cd necropolis/web
cp .env.example .env.local     # optional: add CG_API_KEY for the keyed API
npm install
npm run dev                    # http://localhost:3000
```

Try `/seance`, `/city`, and a grave at `/grave/<mint>`. To test a Blink, open `http://localhost:3000/api/actions/seance`, or use [dial.to](https://dial.to) with the deployed URL.

To crawl and rebuild the data yourself, run from the repo root with `CG_API_KEY` in `.env`:

```bash
node --env-file=.env crawler/crawl.mjs   # leave running; writes data/*.ndjson (add --publish to push the data branch)
node scripts/build-data.mjs              # data -> web/corpus/corpus.json + web/public/necropolis.json
node scripts/backtest.mjs 6h             # or 1h, 24h; writes data/backtest-<h>.json
```

## Repo layout

| Path | What it is |
|---|---|
| `crawler/crawl.mjs` | The crawler: births, rechecks, token info, rate limiting, publishing every 2 hours |
| `scripts/build-data.mjs` | Turns the crawl into the corpus: the death rule and the cause of death |
| `scripts/publish-data.mjs` | Pushes the newest graveyard to the `data` branch |
| `scripts/backtest.mjs` | Walk-forward backtest of the ghost score |
| `web/src/lib/seance.ts` | Séance+: nearest neighbours and the ghost score |
| `web/src/lib/coingecko.ts` | API client with a shared cache |
| `web/src/lib/solana.ts`, `web/src/app/api/actions` | Pay respects, the respects count, Solana Actions |
| `web/src/components/CityScene.tsx` | The 3D graveyard (three.js) |

## Credits

Market data [Powered by Coingecko API](https://www.coingecko.com/en/api?utm_source=necropolis&utm_medium=referral). This is not financial advice: the score describes what happened to similar tokens, not what will happen to this one.
