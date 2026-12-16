# Provenance

Where each row's truth came from, and which parts are synthetic. All data was collected on 2026-12-16 UTC.

## The `truth` field
`truth` is the reference answer the judge compares miners' answers with. It was derived from the verified `chosen` answer, so the two cannot disagree:
- WALLET_BALANCE_CHECK_GENERAL and ONCHAIN_TX_LOOKUP_GENERAL: `truth` is the same text as `chosen` (the chain readings described below).
- URL_SAFE_GENERAL: `truth` is `chosen` without the trailing source link.
- FACT_CHECK_GENERAL: `truth` is the verdict and reasoning of `chosen`, without the source list. The sources stay in `chosen`.
Nothing new was looked up for `truth`, so its provenance is the same as `chosen`'s below. `truth` never equals `rejected`.

## What is synthetic
- **Every `rejected` answer in all four files is synthetic.** We wrote it to be plausible but wrong.
- The `prompt` wording is written by us from templates.
- Fake source URLs in rejected FACT_CHECK answers use real-looking hosts with invented paths (for example `https://www.reuters.com/fact-check/claim-1000`). They do not exist.

## WALLET_BALANCE_CHECK_GENERAL
- **Chosen (25 value rows):** each balance was read from a public RPC with the Verità Solana/EVM miner code in `/miner`, then re-read independently:
  - Ethereum, Base, Sepolia: a second provider (`eth.drpc.org`, `mainnet.base.org`, `sepolia.drpc.org`). Values matched.
  - Solana native SOL: `solana-rpc.publicnode.com`.
  - Solana tokens (USDC, JUP, BONK): `api.mainnet-beta.solana.com` `getTokenAccountsByOwner`. This is the same provider the miner tries first, though through separate code, so this check is only partly independent. One Raydium USDC reading differed by about 7e-8 relative between reads because balances move. That is inside tolerance.
  - ENS names (`ens.eth`, `wallet.ensdao.eth`, `uniswap.eth`) were resolved and confirmed through a second endpoint.
- **Failure rows (5):** `0x12345abc` (too short), a Solana address ending in `0` (not base58), two made-up chains (`blorbchain`, `ethereumx-9000`) and an unresolvable ENS name (`zzz-no-such-name-4821.eth`, confirmed to resolve to nothing). The truth is the address and chain rules, and the missing ENS record.
- **Rejected:** rotates through four synthetic types: wrong number, wrong chain, wrong token symbol, and a confident balance given without any lookup.

## ONCHAIN_TX_LOOKUP_GENERAL
- **Chosen:** each transaction was read through the miner, then compared with a raw JSON-RPC read (`eth_getTransactionByHash` and `eth_getTransactionReceipt` on a second provider; `getTransaction` with jsonParsed encoding on `solana-rpc.publicnode.com`). Only rows where status, sender, recipient, block and value matched were kept. EVM values are exact (`formatEther`).
- **Mix:** Ethereum 8, Base 6, Sepolia 4, Solana 9 (6 SOL transfers, 1 SPL token transfer, 2 failed), 3 not-found (random hashes that returned nothing on both providers). EVM includes plain transfers, contract calls, reverted transactions and contract creations.
- **Rejected:** rotates through five synthetic types: status flipped, invented sender, wrong block, wrong value, and invented details with no lookup.

## URL_SAFE_GENERAL
The verdict is one of the intent's values (Safe, Suspicious, Malicious, Unknown). We left out the `detections` count because it cannot be verified.
- **Known bad, test pages (10):** WICAR (`malware.wicar.org`), Google Safe Browsing test pages, Palo Alto Networks URL filtering test pages and the EICAR test file. These are *test* resources built to be flagged. The chosen answer says so. Sources: wicar.org, Palo Alto Networks documentation, the Google Safe Browsing developer group, and eicar.org. The Safe Browsing test paths come from Google group posts (no current official page was found).
- **Brand-impersonation lookalikes (4):** these are made-up domains from `docs/LINK_TESTS.md`. The verdict is **Suspicious** based on the name pattern only. We did not confirm they are in any threat feed, and the answers say so.
- **Known good (16):** `docs/LINK_TESTS.md` entries plus other major sites. Each one was checked as the organisation's own domain by finding the organisation's about page or product page on that domain. We did not run a malware engine, so no scan claim is made.
- **Rejected:** the opposite verdict, or an unsupported claim (invented engine counts, invented domain age, invented trust lists).

## FACT_CHECK_GENERAL
- **Chosen:** each claim was checked with a web search and the cited pages are named in the answer. Sources used include NASA, NOAA, WHO, CDC, FDA, FTC, NIST, Genome.gov, MedlinePlus, Harvard Health, Johns Hopkins, USGS, NPS, Kew, bitcoin.org, ethereum.org, ESPN, Olympics.com, Scientific American, Snopes, National Geographic, napoleon.org, the CIA World Factbook and the US State Department Office of the Historian.
- **8 claims** come from `docs/CLAIM_TESTS.md`. The Musk giveaway claim is written out in full as "Elon Musk is giving away 5000 BTC to anyone who sends 0.1 BTC."
- **Unverified (3):** vague or future claims with no named subject. The chosen answer says why they cannot be checked.
- **Mostly False (1):** the Napoleon height claim, because sources differ in detail.
- Search summaries were read, not full pages (the page-scraping tool had no credits left). Titles and URLs came from search results.
- **Rejected:** a flipped verdict, a correct verdict with an invented source URL, or a flipped verdict with an invented source URL.
