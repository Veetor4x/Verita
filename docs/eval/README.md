# Verità evaluation material for Telegraph

Preference pairs for four Telegraph intents, 30 rows each, for the Anjoman "Evaluate" upload form.

| File | Intent | Rows |
|---|---|---|
| `WALLET_BALANCE_CHECK_GENERAL.jsonl` | WALLET_BALANCE_CHECK_GENERAL | 30 |
| `ONCHAIN_TX_LOOKUP_GENERAL.jsonl` | ONCHAIN_TX_LOOKUP_GENERAL | 30 |
| `URL_SAFE_GENERAL.jsonl` | URL_SAFE_GENERAL | 30 |
| `FACT_CHECK_GENERAL.jsonl` | FACT_CHECK_GENERAL | 30 |

## Format
One JSON object per line with exactly three string fields: `prompt`, `chosen` (the better answer), `rejected` (the worse answer).

## Rules followed
- Every `chosen` answer was checked against a second independent source (see `PROVENANCE.md`).
- Every `rejected` answer is **synthetic**: it was written by us to be plausible but wrong. They are not real model outputs.
- No private data or secrets. Addresses are public on-chain data and belong to organisations, contracts or exchanges where possible.
- Answers are self-contained and stay inside the intent's real scope (for example, URL answers use only the verdict and a short summary, and no engine counts).
- Balances change. Balance rows are snapshots taken on 2026-12-16 UTC and say so in the answer.

## Validate
```bash
for f in *.jsonl; do
  jq -e 'keys==["chosen","prompt","rejected"] and ([.[]|type=="string" and length>0]|all) and .chosen!=.rejected' "$f" >/dev/null && echo "$f ok $(wc -l <"$f") rows, $(jq -r .prompt "$f" | sort | uniq -d | wc -l) duplicate prompts"
done
```
