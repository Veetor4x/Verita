# Wallet X-ray (Solana): tests

Run Dec 2, 2026 on real public mainnet wallets, through the live `POST /wallet` route (results saved, receipts in Neon).
Prices and cross-checks are bought from Telegraph (testnet USDC, escrow). Wallet data is read free from public Solana RPC.

| Wallet | Why chosen | Result | Cost | Receipts |
|---|---|---|---|---|
| `9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM` | Big: 9.3M SOL, 3,146 token accounts | 🔴 | $0.06 | 6 |
| `2ShtqGdm59XWZ5kVufe2ao4y2H5VDZZrrwshka5vDTEF` | Small: 0.05 SOL (about $4), 1 token | 🟡 | $0.02 | 2 |
| `9D8xSHWqF9NJWqCtn3rNxYEox63aCbWxYzTMfMur7Cc9` | Spam: 325 tokens, a fake USDC among them | 🔴 | $0.06 | 6 |

## What each showed
- **Big wallet:** total about $718M. 🔴 "3 tokens pretend to be WIF and USDT" (real fakes, checked by hand: e.g. a "USDT" whose mint is not Tether's). 🟡 94% in SOL. 🟢 no approvals. 31 s.
- **Small wallet:** about $4. 🟡 100% in SOL (rule is >50%, so it fires even for a tiny SOL-only wallet), 🟢 no approvals, 🟢 no fake tokens. Second run was a cache hit at $0. 14 s.
- **Spam wallet:** 🔴 "1 token pretends to be USDC" (one name uses look-alike letters). 🟢 no approvals, 🟢 no fast drains. 23 s.
- Telegraph's SOL balance cross-check agreed with the Solana node on all three wallets.

## Telegraph: which intents answer for Solana?
Probed with real purchases ($0.01 each) before building.

| Intent | Result for Solana |
|---|---|
| `CRYPTO_PRICE_USD` | ✅ Works by symbol (SOL, BONK, ...). Top miners `2864`, `6236` answer. **Used** for all prices. |
| `WALLET_BALANCE_CHECK_GENERAL` (`chain: solana`) | ✅ Only some miners: `6194` returns real data; `5405`, `5048` return empty fields. **Used** as a cross-check. |
| `SANCTIONS_SCREENING_MATCH_GENERAL` | ✅ Miner `6255` screens a Solana address (returns list names). **Used** only for an address that received drained funds. |
| `TOKEN_HOLDER_COUNT_GENERAL` | ❌ Empty answers, or EVM-only (`0x` required) miners. |
| `TRANSACTION_RISK_GENERAL` | ❌ "Ethereum mainnet / ERC-20 only". |
| `FRAUD_RISK_GENERAL` | ❌ Junk text (unrelated lists) or EVM-only. |
| `ONCHAIN_TX_LOOKUP_GENERAL` | ⚪ Not retried for Solana; existing EVM check is unchanged. |
| `TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL` | ❌ No `chain` param; not usable for Solana mints. |

## Honest limits
- **Approvals (delegates):** none of the 3 wallets (nor ~20 more scanned) had an SPL delegate set, so this rule is covered by unit tests on real RPC-shaped data, not a live example.
- **Compromised-wallet "sweep" rule:** the last 20 moves are checked (money in, then 80%+ out within 10 s). No live sweep wallet was found; covered by unit tests. Very busy wallets (exchange or bot) are skipped on purpose. On the big wallet this finding was 🟢 (clean or skipped as too busy), so it is not in the top 3.
- **Token names:** the first 240 unknown tokens per wallet are read (a wallet with thousands has the rest counted, not named).
- **Prices:** only well-known tokens (SOL, USDC, USDT, JUP, BONK, WIF, ...) are priced; everything else shows "no price" (that is part of the spam signal).
- A token that shares a name with a known one but has another mint is called fake; real Wormhole USDC/USDT are allowed.
- Public RPC rate limits can slow a run (falls back between two nodes).
