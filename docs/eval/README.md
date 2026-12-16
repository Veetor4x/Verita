# Verità evaluation material for Telegraph

Preference pairs for four Telegraph intents, 30 rows each, for the Anjoman evaluation pool (new row format with `truth`).

| File | Intent | Rows |
|---|---|---|
| `WALLET_BALANCE_CHECK_GENERAL.jsonl` | WALLET_BALANCE_CHECK_GENERAL | 30 |
| `ONCHAIN_TX_LOOKUP_GENERAL.jsonl` | ONCHAIN_TX_LOOKUP_GENERAL | 30 |
| `URL_SAFE_GENERAL.jsonl` | URL_SAFE_GENERAL | 30 |
| `FACT_CHECK_GENERAL.jsonl` | FACT_CHECK_GENERAL | 30 |

## Format
One JSON object per line with exactly four string fields (`label_kind` defaults to `preference_pair`):
- `prompt`: the question.
- `truth`: the verified reference answer. The judge reads its first 700 characters.
- `chosen`: a sample better answer.
- `rejected`: a sample worse answer.

All four intents here are **judgment** intents, so `truth` is a reference answer and no separate truth-source upload is needed. Truth sources are only for deterministic and hybrid intents such as URL_SCAN_VERDICT and THREAT_INTELLIGENCE_INDICATOR, which these files do not cover.

## Rules followed
- Every `chosen` answer was checked against a second independent source (see `PROVENANCE.md`).
- Every `rejected` answer is **synthetic**: it was written by us to be plausible but wrong. They are not real model outputs.
- No private data or secrets. Addresses are public on-chain data and belong to organisations, contracts or exchanges where possible.
- Answers are self-contained and stay inside the intent's real scope (for example, URL answers use only the verdict and a short summary, and no engine counts).
- Balances change. Balance rows are snapshots taken on 2026-12-16 UTC and say so in the answer.

## Validate
```bash
for f in *.jsonl; do
  jq -e '. as $r | (keys==["chosen","prompt","rejected","truth"]) and ([.[]|type=="string" and length>=8]|all) and $r.chosen!=$r.rejected and $r.truth!=$r.rejected and ($r.chosen|startswith($r.truth))' "$f" >/dev/null && echo "$f ok $(wc -l <"$f") rows, $(jq -r .prompt "$f" | sort | uniq -d | wc -l) duplicate prompts"
done
```
