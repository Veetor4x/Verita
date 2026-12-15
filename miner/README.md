# verita-solana-miner

A [Telegraph](https://anjoman.ai) **miner** that answers two canonical intents straight from free public blockchain RPCs. No LLM, no API keys, no database.

| Intent | Endpoint | What it answers |
|---|---|---|
| `WALLET_BALANCE_CHECK_GENERAL` | `POST /balance` | `address, chain, balance, token_symbol, as_of` for the native coin, an SPL token or an ERC-20 token. ENS `.eth` names work. |
| `ONCHAIN_TX_LOOKUP_GENERAL` | `POST /tx` | `tx_hash, status, from, to, block_number, value_eth` (+ `value_native`, `symbol` for Solana). |

Chains: **Solana (mainnet), Ethereum, Base, Ethereum Sepolia.**

## Why
Telegraph had plenty of EVM miners and almost no Solana supply: when Verità's Wallet X-ray asked for a Solana balance, the top miners returned empty answers or "EVM only" errors. This miner fills that gap, and reuses the Solana reading code from the Wallet X-ray (`backend/src/solana`).

## Endpoints
All JSON. Clean 4xx on bad input (never 5xx for the caller's mistakes), `GET /health`, `GET /miner.yaml` (the exact bytes whose sha256 is registered on-chain).

```bash
curl -s -XPOST $URL/balance -H 'content-type: application/json' -d '{"address":"vitalik.eth","chain":"ethereum"}'
curl -s -XPOST $URL/balance -H 'content-type: application/json' -d '{"address":"H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS","chain":"solana","token":"USDC"}'
curl -s -XPOST $URL/tx      -H 'content-type: application/json' -d '{"tx_hash":"0x98b9bd84b18c825f798b836e65f66195763878a3f42c285a31c2ccebaa68fcaf","chain":"sepolia"}'
```

**Balance.** `chain` accepts `solana`/`sol`, `ethereum`/`eth`/`mainnet`, `base`, `sepolia`/`Ethereum Sepolia`, or chain ids `1`, `8453`, `11155111`. `token` is empty/`SOL`/`ETH` for the native coin, a symbol (Solana: USDC, USDT, JUP, BONK… ; EVM: USDC, USDT, DAI, WETH… per chain) or a contract / mint address. If `chain` is missing, a base58 address means Solana, anything else Ethereum. ENS names are resolved on Ethereum mainnet. `balance` is in whole units (never wei or lamports).

**Tx.** `status` is `confirmed | reverted | pending | not_found`. A well-formed hash that does not exist is a normal answer (`200`, `not_found`). If `chain` is missing it is detected: base58 signature → Solana; `0x` hash → searched on Ethereum, Base and Sepolia at once. For Solana, `value_eth` holds the SOL moved by the fee payer (extra fields: `value_native`, `symbol: "SOL"`, `kind`, `fee_native`, `token_transfers`). For a contract creation, `to` is the new contract.

**Errors** `{ "error": "<code>", "message": "…" }`: `400` malformed input (`invalid_address`, `invalid_tx_hash`, `missing_field`, `chain_mismatch`, `invalid_request`), `422` valid but unserved (`unsupported_chain`, `unknown_token`, `not_a_token`, `ens_not_found`), `429` rate limit (120/min/IP), `502/504` the public RPC failed or was too slow. Every answer comes back in under 10 s (9 s hard deadline).

## Run
```bash
cd miner && npm install && npm run dev        # http://localhost:8080
npm test                                      # unit tests
BASE_URL=http://localhost:8080 npm run cases  # 37 real-chain cases -> docs/TESTS.md
npm run check                                 # validates miner.yaml, prints its sha256
```
Optional env (see `.env.example`): your own RPC URLs are tried first. Render: root dir `miner`, build `npm ci --include=dev && npm run build`, start `npm start`.

## Test results
**37 / 37 pass** (19 balance + 18 tx, including the docs example `vitalik.eth` on ethereum, Solana wallets, SPL tokens, Base, a Sepolia tx, Solana SOL/SPL/failed txs, and failure cases). Most are re-read with a raw RPC call to a separate node and compared. Full output: [docs/TESTS.md](docs/TESTS.md).

## Limits
- Reads come from free public RPCs, so they can be rate-limited or slow. Each chain has 2-3 endpoints; Solana calls are hedged (backup after 1.5 s).
- Public nodes prune old data: a very old EVM transaction can come back `not_found` (e.g. block 46147 was not served). Treat `not_found` as "not on this node".
- Solana mainnet only (no devnet). Balances are `confirmed` commitment. `value_eth` for Solana is the SOL sent by the fee payer via system transfers, not swap/DeFi flows.
- Token symbols are a small built-in list; anything else needs the contract / mint address.
- Render free tier sleeps when idle: keep `/health` pinged (UptimeRobot) so validation questions don't hit a cold start.
