# Test results

Run on 2026-12-16T11:15:32.866Z against the deployed miner (https://verita-solana-miner.onrender.com), using real public RPCs (Solana mainnet, Ethereum, Base, Sepolia).
Cases marked "Independent check" re-read the same fact with a raw JSON-RPC call to a separate node and compare (balances: within 1%, because balances move).

**38 passed, 0 failed, 38 total.**

| # | Intent | Case | HTTP | Time | Result |
|---|---|---|---|---|---|
| B1 | balance | Docs example: balance of vitalik.eth on ethereum | 200 | 122 ms | ✅ |
| B2 | balance | ENS + ERC-20 by symbol, chain written "Ethereum Mainnet" | 200 | 371 ms | ✅ |
| B3 | balance | Chain alias "eth", lower-case 0x address, token = native word | 200 | 54 ms | ✅ |
| B4 | balance | Solana native SOL balance | 200 | 45 ms | ✅ |
| B5 | balance | Solana SPL token by symbol (USDC) | 200 | 72 ms | ✅ |
| B6 | balance | Solana SPL token by mint address (USDT) | 200 | 66 ms | ✅ |
| B7 | balance | Solana: chain missing, address is base58 → Solana detected | 200 | 51 ms | ✅ |
| B8 | balance | Base native ETH | 200 | 324 ms | ✅ |
| B9 | balance | Base ERC-20 by symbol (USDC) | 200 | 386 ms | ✅ |
| B10 | balance | Sepolia native ETH ("Ethereum Sepolia") | 200 | 368 ms | ✅ |
| B11 | balance | Sepolia test USDC by contract address (Telegraph bond pool) | 200 | 567 ms | ✅ |
| B12 | balance | Failure: not an address | 400 | 3 ms | ✅ |
| B13 | balance | Failure: Solana address on an EVM chain | 400 | 3 ms | ✅ |
| B14 | balance | Failure: unsupported chain (avalanche) | 422 | 1 ms | ✅ |
| B15 | balance | Failure: unknown token symbol | 422 | 2 ms | ✅ |
| B16 | balance | Failure: ENS name that does not exist | 422 | 75 ms | ✅ |
| B17 | balance | Failure: token address that is not a token (a wallet) | 422 | 58 ms | ✅ |
| B18 | balance | Failure: address missing | 400 | 2 ms | ✅ |
| B19 | balance | Failure: body is not valid JSON | 400 | 2 ms | ✅ |
| T1 | tx | Ethereum: contract call with value 0 (block 26638220) | 200 | 70 ms | ✅ |
| T2 | tx | Ethereum: recent transfer with value | 200 | 68 ms | ✅ |
| T3 | tx | Ethereum: reverted transaction | 200 | 57 ms | ✅ |
| T4 | tx | Base transaction | 200 | 60 ms | ✅ |
| T5 | tx | Sepolia transaction ("Ethereum Sepolia") | 200 | 70 ms | ✅ |
| T6 | tx | Sepolia contract creation: "to" is the new contract | 200 | 76 ms | ✅ |
| T7 | tx | Solana: SOL transfer (value in value_eth, plus value_native + symbol) | 200 | 533 ms | ✅ |
| T8 | tx | Solana: SPL token transfer | 200 | 295 ms | ✅ |
| T9 | tx | Solana: failed transaction → reverted | 200 | 261 ms | ✅ |
| T10 | tx | Chain missing, base58 signature → Solana detected | 200 | 275 ms | ✅ |
| T11 | tx | Chain missing, 0x hash → searched on ethereum, base and sepolia | 200 | 794 ms | ✅ |
| T12 | tx | Chain left empty ("") and Sepolia hash | 200 | 425 ms | ✅ |
| T13 | tx | Valid-looking EVM hash that does not exist → status not_found (200) | 200 | 215 ms | ✅ |
| T14 | tx | Valid-looking Solana signature that does not exist → not_found (200) | 200 | 407 ms | ✅ |
| T15 | tx | Failure: malformed hash | 400 | 3 ms | ✅ |
| T16 | tx | Wrong chain (ethereum) for a Solana signature → the format wins, Solana answers | 200 | 227 ms | ✅ |
| T17 | tx | Unknown chain name (bitcoin) for a real Ethereum hash → searched on all chains, found on ethereum | 200 | 333 ms | ✅ |
| T19 | tx | Wrong chain asked (ethereum) for a Base hash → found on base, answer says so | 200 | 435 ms | ✅ |
| T18 | tx | Failure: tx_hash missing | 400 | 2 ms | ✅ |

## Details

### B1. Docs example: balance of vitalik.eth on ethereum

```
POST /balance
{"address":"vitalik.eth","chain":"ethereum"}
```
Result: **✅ pass**, HTTP 200, 122 ms

```json
{
  "address": "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  "chain": "ethereum",
  "balance": 5.958547127258313,
  "token_symbol": "ETH",
  "as_of": "2026-12-16T11:15:21.557Z",
  "resolved_from": "vitalik.eth",
  "summary": "vitalik.eth resolves to 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045. Address 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 on Ethereum: balance 5.958547127258313 ETH (native coin). Read from the chain at 2026-12-16T11:15:21.557Z."
}
```

Independent check: independent eth_getBalance = 5.958547127258313 → MATCH

### B2. ENS + ERC-20 by symbol, chain written "Ethereum Mainnet"

```
POST /balance
{"address":"vitalik.eth","chain":"Ethereum Mainnet","token":"USDC"}
```
Result: **✅ pass**, HTTP 200, 371 ms

```json
{
  "address": "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  "chain": "ethereum",
  "balance": 55.390364,
  "token_symbol": "USDC",
  "as_of": "2026-12-16T11:15:22.260Z",
  "token_address": "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  "resolved_from": "vitalik.eth",
  "summary": "vitalik.eth resolves to 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045. Address 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 on Ethereum: balance 55.390364 USDC. Read from the chain at 2026-12-16T11:15:22.260Z."
}
```

Independent check: independent balanceOf = 55.390364 → MATCH

### B3. Chain alias "eth", lower-case 0x address, token = native word

```
POST /balance
{"address":"0xd8da6bf26964af9d7eed9e03e53415d37aa96045","chain":"eth","token":"ETH"}
```
Result: **✅ pass**, HTTP 200, 54 ms

```json
{
  "address": "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  "chain": "ethereum",
  "balance": 5.958547127258313,
  "token_symbol": "ETH",
  "as_of": "2026-12-16T11:15:22.372Z",
  "summary": "Address 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 on Ethereum: balance 5.958547127258313 ETH (native coin). Read from the chain at 2026-12-16T11:15:22.372Z."
}
```

Independent check: independent eth_getBalance = 5.958547127258313 → MATCH

### B4. Solana native SOL balance

```
POST /balance
{"address":"H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS","chain":"solana"}
```
Result: **✅ pass**, HTTP 200, 45 ms

```json
{
  "address": "H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS",
  "chain": "solana",
  "balance": 26290.180706611,
  "token_symbol": "SOL",
  "as_of": "2026-12-16T11:15:22.479Z",
  "summary": "Address H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS on Solana: balance 26290.180706611 SOL (native coin). Read from the chain at 2026-12-16T11:15:22.479Z."
}
```

Independent check: independent getBalance = 26290.180706611 → MATCH

### B5. Solana SPL token by symbol (USDC)

```
POST /balance
{"address":"H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS","chain":"Solana","token":"USDC"}
```
Result: **✅ pass**, HTTP 200, 72 ms

```json
{
  "address": "H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS",
  "chain": "solana",
  "balance": 1909877.142575,
  "token_symbol": "USDC",
  "as_of": "2026-12-16T11:15:22.871Z",
  "token_address": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "summary": "Address H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS on Solana: balance 1909877.142575 USDC. Read from the chain at 2026-12-16T11:15:22.871Z."
}
```

Independent check: independent read failed: Indexed requests require a personal token. Get one at: https://www.allnodes.com/publicnode

### B6. Solana SPL token by mint address (USDT)

```
POST /balance
{"address":"9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM","chain":"sol","token":"Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"}
```
Result: **✅ pass**, HTTP 200, 66 ms

```json
{
  "address": "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
  "chain": "solana",
  "balance": 0,
  "token_symbol": "USDT",
  "as_of": "2026-12-16T11:15:22.988Z",
  "token_address": "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  "summary": "Address 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM on Solana: balance 0 USDT. Read from the chain at 2026-12-16T11:15:22.988Z."
}
```

Independent check: independent read failed: Indexed requests require a personal token. Get one at: https://www.allnodes.com/publicnode

### B7. Solana: chain missing, address is base58 → Solana detected

```
POST /balance
{"address":"9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"}
```
Result: **✅ pass**, HTTP 200, 51 ms

```json
{
  "address": "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
  "chain": "solana",
  "balance": 9000003.43702498,
  "token_symbol": "SOL",
  "as_of": "2026-12-16T11:15:23.088Z",
  "summary": "Address 9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM on Solana: balance 9000003.43702498 SOL (native coin). Read from the chain at 2026-12-16T11:15:23.088Z."
}
```

Independent check: independent getBalance = 9000003.43702498 → MATCH

### B8. Base native ETH

```
POST /balance
{"address":"0x4200000000000000000000000000000000000016","chain":"base"}
```
Result: **✅ pass**, HTTP 200, 324 ms

```json
{
  "address": "0x4200000000000000000000000000000000000016",
  "chain": "base",
  "balance": 446912.28542944684,
  "token_symbol": "ETH",
  "as_of": "2026-12-16T11:15:23.492Z",
  "summary": "Address 0x4200000000000000000000000000000000000016 on Base: balance 446912.28542944684 ETH (native coin). Read from the chain at 2026-12-16T11:15:23.492Z."
}
```

Independent check: independent eth_getBalance = 446912.2854294468 → MATCH

### B9. Base ERC-20 by symbol (USDC)

```
POST /balance
{"address":"0x4200000000000000000000000000000000000016","chain":"base","token":"USDC"}
```
Result: **✅ pass**, HTTP 200, 386 ms

```json
{
  "address": "0x4200000000000000000000000000000000000016",
  "chain": "base",
  "balance": 0,
  "token_symbol": "USDC",
  "as_of": "2026-12-16T11:15:24.201Z",
  "token_address": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  "summary": "Address 0x4200000000000000000000000000000000000016 on Base: balance 0 USDC. Read from the chain at 2026-12-16T11:15:24.201Z."
}
```

Independent check: independent balanceOf = 0 → MATCH

### B10. Sepolia native ETH ("Ethereum Sepolia")

```
POST /balance
{"address":"0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b","chain":"Ethereum Sepolia"}
```
Result: **✅ pass**, HTTP 200, 368 ms

```json
{
  "address": "0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b",
  "chain": "sepolia",
  "balance": 0.19984995362726876,
  "token_symbol": "ETH",
  "as_of": "2026-12-16T11:15:24.629Z",
  "summary": "Address 0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b on Ethereum Sepolia: balance 0.19984995362726876 ETH (native coin). Read from the chain at 2026-12-16T11:15:24.629Z."
}
```

Independent check: independent eth_getBalance = 0.19984995362726876 → MATCH

### B11. Sepolia test USDC by contract address (Telegraph bond pool)

```
POST /balance
{"address":"0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b","chain":"sepolia","token":"0xcc194e1a843B658526D0D5C431f670028582Ae17"}
```
Result: **✅ pass**, HTTP 200, 567 ms

```json
{
  "address": "0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b",
  "chain": "sepolia",
  "balance": 4252.512364,
  "token_symbol": "USDC",
  "as_of": "2026-12-16T11:15:25.556Z",
  "token_address": "0xcc194e1a843B658526D0D5C431f670028582Ae17",
  "summary": "Address 0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b on Ethereum Sepolia: balance 4252.512364 USDC. Read from the chain at 2026-12-16T11:15:25.556Z."
}
```

Independent check: independent balanceOf = 4252.512364 → MATCH

### B12. Failure: not an address

```
POST /balance
{"address":"not-an-address","chain":"ethereum"}
```
Result: **✅ pass**, HTTP 400, 3 ms

```json
{
  "error": "invalid_address",
  "message": "Not a valid ethereum address (expected 0x + 40 hex characters, or an ENS .eth name)."
}
```

### B13. Failure: Solana address on an EVM chain

```
POST /balance
{"address":"H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS","chain":"base"}
```
Result: **✅ pass**, HTTP 400, 3 ms

```json
{
  "error": "invalid_address",
  "message": "Not a valid base address (expected 0x + 40 hex characters, or an ENS .eth name)."
}
```

### B14. Failure: unsupported chain (avalanche)

```
POST /balance
{"address":"0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b","chain":"avalanche"}
```
Result: **✅ pass**, HTTP 422, 1 ms

```json
{
  "error": "unsupported_chain",
  "message": "Chain \"avalanche\" is not supported. Use one of: solana, ethereum, base, sepolia, arbitrum, optimism, polygon, bsc."
}
```

### B15. Failure: unknown token symbol

```
POST /balance
{"address":"H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS","chain":"solana","token":"NOTATOKEN"}
```
Result: **✅ pass**, HTTP 422, 2 ms

```json
{
  "error": "unknown_token",
  "message": "Unknown Solana token \"NOTATOKEN\". Use a symbol like USDC, USDT, JUP, BONK, or the token's mint address."
}
```

### B16. Failure: ENS name that does not exist

```
POST /balance
{"address":"zzz-this-name-does-not-exist-91827.eth","chain":"ethereum"}
```
Result: **✅ pass**, HTTP 422, 75 ms

```json
{
  "error": "ens_not_found",
  "message": "ENS name zzz-this-name-does-not-exist-91827.eth does not resolve to an address."
}
```

### B17. Failure: token address that is not a token (a wallet)

```
POST /balance
{"address":"0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b","chain":"ethereum","token":"0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"}
```
Result: **✅ pass**, HTTP 422, 58 ms

```json
{
  "error": "not_a_token",
  "message": "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 is not an ERC-20 token contract on ethereum."
}
```

### B18. Failure: address missing

```
POST /balance
{"chain":"solana"}
```
Result: **✅ pass**, HTTP 400, 2 ms

```json
{
  "error": "missing_field",
  "message": "\"address\" is required."
}
```

### B19. Failure: body is not valid JSON

```
POST /balance
{"address": 
```
Result: **✅ pass**, HTTP 400, 2 ms

```json
{
  "error": "invalid_request",
  "message": "Send a small JSON body, e.g. {\"address\":\"…\",\"chain\":\"solana\"}."
}
```

### T1. Ethereum: contract call with value 0 (block 26638220)

```
POST /tx
{"tx_hash":"0x24939aea5527978b101b5247f4e221e0d2531ec3da41414e4fb1c511959103db","chain":"ethereum"}
```
Result: **✅ pass**, HTTP 200, 70 ms

```json
{
  "tx_hash": "0x24939aea5527978b101b5247f4e221e0d2531ec3da41414e4fb1c511959103db",
  "chain": "ethereum",
  "status": "confirmed",
  "from": "0x95b285f143053419a1f51c9b2a34cc2d854910ee",
  "to": "0x23617e59a5925b2a4bf75d73ff6711cd0b29de85",
  "block_number": 26638220,
  "value_eth": 0,
  "value_native": 0,
  "symbol": "ETH",
  "gas_used": 266753,
  "explorer_url": "https://etherscan.io/tx/0x24939aea5527978b101b5247f4e221e0d2531ec3da41414e4fb1c511959103db",
  "summary": "Transaction 0x24939aea5527978b101b5247f4e221e0d2531ec3da41414e4fb1c511959103db on ethereum succeeded in block 26638220. From 0x95b285f143053419a1f51c9b2a34cc2d854910ee to 0x23617e59a5925b2a4bf75d73ff6711cd0b29de85. Value: 0 ETH."
}
```

Independent check: independent eth_getTransactionByHash/Receipt: from 0x95b285f143053419a1f51c9b2a34cc2d854910ee, block 26638220, value 0, receipt status 0x1 → MATCH

### T2. Ethereum: recent transfer with value

```
POST /tx
{"tx_hash":"0x42d10cd6564aa148df29b0d073cbff588de0d2a6e37dc8dea252b3c6d2accad2","chain":"eth"}
```
Result: **✅ pass**, HTTP 200, 68 ms

```json
{
  "tx_hash": "0x42d10cd6564aa148df29b0d073cbff588de0d2a6e37dc8dea252b3c6d2accad2",
  "chain": "ethereum",
  "status": "confirmed",
  "from": "0x9b2f1aea13c68ab9877aba77a42f1dfa4559ee2d",
  "to": "0xba412d8b36bfd7d65dff5cc0df7b3c29a7eae687",
  "block_number": 26638220,
  "value_eth": 0.01,
  "value_native": 0.01,
  "symbol": "ETH",
  "gas_used": 168404,
  "explorer_url": "https://etherscan.io/tx/0x42d10cd6564aa148df29b0d073cbff588de0d2a6e37dc8dea252b3c6d2accad2",
  "summary": "Transaction 0x42d10cd6564aa148df29b0d073cbff588de0d2a6e37dc8dea252b3c6d2accad2 on ethereum succeeded in block 26638220. From 0x9b2f1aea13c68ab9877aba77a42f1dfa4559ee2d to 0xba412d8b36bfd7d65dff5cc0df7b3c29a7eae687. Value: 0.01 ETH."
}
```

Independent check: independent eth_getTransactionByHash/Receipt: from 0x9b2f1aea13c68ab9877aba77a42f1dfa4559ee2d, block 26638220, value 0.01, receipt status 0x1 → MATCH

### T3. Ethereum: reverted transaction

```
POST /tx
{"tx_hash":"0x7892290dfa5239976d78b0405beefaf0d2247a1ae43a41ea1a7994ab2f313cfb","chain":"ethereum"}
```
Result: **✅ pass**, HTTP 200, 57 ms

```json
{
  "tx_hash": "0x7892290dfa5239976d78b0405beefaf0d2247a1ae43a41ea1a7994ab2f313cfb",
  "chain": "ethereum",
  "status": "reverted",
  "from": "0x0f512ce3d9ec9c843d9782e87c9a619f0772c67e",
  "to": "0x7a250d5630b4cf539739df2c5dacb4c659f2488d",
  "block_number": 26638220,
  "value_eth": 0,
  "value_native": 0,
  "symbol": "ETH",
  "gas_used": 57999,
  "explorer_url": "https://etherscan.io/tx/0x7892290dfa5239976d78b0405beefaf0d2247a1ae43a41ea1a7994ab2f313cfb",
  "summary": "Transaction 0x7892290dfa5239976d78b0405beefaf0d2247a1ae43a41ea1a7994ab2f313cfb on ethereum FAILED (reverted) in block 26638220. From 0x0f512ce3d9ec9c843d9782e87c9a619f0772c67e to 0x7a250d5630b4cf539739df2c5dacb4c659f2488d. Value: 0 ETH."
}
```

Independent check: independent eth_getTransactionByHash/Receipt: from 0x0f512ce3d9ec9c843d9782e87c9a619f0772c67e, block 26638220, value 0, receipt status 0x0 → MATCH

### T4. Base transaction

```
POST /tx
{"tx_hash":"0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403","chain":"base"}
```
Result: **✅ pass**, HTTP 200, 60 ms

```json
{
  "tx_hash": "0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403",
  "chain": "base",
  "status": "confirmed",
  "from": "0x05c69c254e0508c2d495422d71844b83d288fee0",
  "to": "0xd6145b2d3f379919e8cdeda7b97e37c4b2ca9c40",
  "block_number": 70889152,
  "value_eth": 0.0934387065776091,
  "value_native": 0.0934387065776091,
  "symbol": "ETH",
  "gas_used": 144290,
  "explorer_url": "https://basescan.org/tx/0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403",
  "summary": "Transaction 0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403 on base succeeded in block 70889152. From 0x05c69c254e0508c2d495422d71844b83d288fee0 to 0xd6145b2d3f379919e8cdeda7b97e37c4b2ca9c40. Value: 0.0934387065776091 ETH."
}
```

Independent check: independent eth_getTransactionByHash/Receipt: from 0x05c69c254e0508c2d495422d71844b83d288fee0, block 70889152, value 0.09343870657760908, receipt status 0x1 → MATCH

### T5. Sepolia transaction ("Ethereum Sepolia")

```
POST /tx
{"tx_hash":"0x98b9bd84b18c825f798b836e65f66195763878a3f42c285a31c2ccebaa68fcaf","chain":"Ethereum Sepolia"}
```
Result: **✅ pass**, HTTP 200, 70 ms

```json
{
  "tx_hash": "0x98b9bd84b18c825f798b836e65f66195763878a3f42c285a31c2ccebaa68fcaf",
  "chain": "sepolia",
  "status": "confirmed",
  "from": "0xa9e83e1529bad9e955c63f30ec7ca03a773a8f13",
  "to": "0xa9e83e1529bad9e955c63f30ec7ca03a773a8f13",
  "block_number": 12345229,
  "value_eth": 1e-14,
  "value_native": 1e-14,
  "symbol": "ETH",
  "gas_used": 12000,
  "explorer_url": "https://sepolia.etherscan.io/tx/0x98b9bd84b18c825f798b836e65f66195763878a3f42c285a31c2ccebaa68fcaf",
  "summary": "Transaction 0x98b9bd84b18c825f798b836e65f66195763878a3f42c285a31c2ccebaa68fcaf on sepolia succeeded in block 12345229. From 0xa9e83e1529bad9e955c63f30ec7ca03a773a8f13 to 0xa9e83e1529bad9e955c63f30ec7ca03a773a8f13. Value: 1e-14 ETH."
}
```

Independent check: independent eth_getTransactionByHash/Receipt: from 0xa9e83e1529bad9e955c63f30ec7ca03a773a8f13, block 12345229, value 1e-14, receipt status 0x1 → MATCH

### T6. Sepolia contract creation: "to" is the new contract

```
POST /tx
{"tx_hash":"0x11741d58ba1285ee59310bd49171295e220f09da4c4c295e1d74480802f3ee2d","chain":"sepolia"}
```
Result: **✅ pass**, HTTP 200, 76 ms

```json
{
  "tx_hash": "0x11741d58ba1285ee59310bd49171295e220f09da4c4c295e1d74480802f3ee2d",
  "chain": "sepolia",
  "status": "reverted",
  "from": "0xf516558f7f7668e93c2686ed77bd3ccfdad084bf",
  "to": "0xe60a01687c8ac474e69c9395ef3f80ac64a12105",
  "block_number": 12345220,
  "value_eth": 0,
  "value_native": 0,
  "symbol": "ETH",
  "gas_used": 380000,
  "explorer_url": "https://sepolia.etherscan.io/tx/0x11741d58ba1285ee59310bd49171295e220f09da4c4c295e1d74480802f3ee2d",
  "summary": "Transaction 0x11741d58ba1285ee59310bd49171295e220f09da4c4c295e1d74480802f3ee2d on sepolia FAILED (reverted) in block 12345220. From 0xf516558f7f7668e93c2686ed77bd3ccfdad084bf to 0xe60a01687c8ac474e69c9395ef3f80ac64a12105. Value: 0 ETH."
}
```

Independent check: to = 0xe60a01687c8ac474e69c9395ef3f80ac64a12105 (receipt.contractAddress: 0xe60a01687c8ac474e69c9395ef3f80ac64a12105)

### T7. Solana: SOL transfer (value in value_eth, plus value_native + symbol)

```
POST /tx
{"tx_hash":"aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam","chain":"solana"}
```
Result: **✅ pass**, HTTP 200, 533 ms

```json
{
  "tx_hash": "aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam",
  "chain": "solana",
  "status": "confirmed",
  "from": "H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS",
  "to": "Aq4MVmA5V9Qd2zyrz1DDeHbu2D9K1svmQmcFGQgEp6QB",
  "block_number": 481948974,
  "value_eth": 102.281013554,
  "value_native": 102.281013554,
  "symbol": "SOL",
  "kind": "sol_transfer",
  "fee_native": 0.000008,
  "block_time": "2026-12-15T21:01:05.000Z",
  "explorer_url": "https://solscan.io/tx/aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam",
  "summary": "Transaction aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam on solana succeeded in block 481948974. From H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS to Aq4MVmA5V9Qd2zyrz1DDeHbu2D9K1svmQmcFGQgEp6QB. Value: 102.281013554 SOL."
}
```

Independent check: independent getTransaction: fee payer H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS, slot 481948974, err null → MATCH

### T8. Solana: SPL token transfer

```
POST /tx
{"tx_hash":"3ZpDZWmsEmnUZV2r5EYEiTfuZCnsngjStWHaWngFcyMkDo6Lz5FJuRK91NEP5huLTMtGWZaWPquxMTcDkfbZmVE5","chain":"Solana"}
```
Result: **✅ pass**, HTTP 200, 295 ms

```json
{
  "tx_hash": "3ZpDZWmsEmnUZV2r5EYEiTfuZCnsngjStWHaWngFcyMkDo6Lz5FJuRK91NEP5huLTMtGWZaWPquxMTcDkfbZmVE5",
  "chain": "solana",
  "status": "confirmed",
  "from": "H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS",
  "to": "DqsoaQA5AswKwEZYwmJxHvhG21BVm2RheP5NqAhDGqjn",
  "block_number": 481948996,
  "value_eth": 0,
  "value_native": 0,
  "symbol": "SOL",
  "kind": "token_transfer",
  "fee_native": 0.0001065,
  "block_time": "2026-12-15T21:01:09.000Z",
  "token_transfers": [
    {
      "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      "amount": 20,
      "to": "DqsoaQA5AswKwEZYwmJxHvhG21BVm2RheP5NqAhDGqjn"
    }
  ],
  "explorer_url": "https://solscan.io/tx/3ZpDZWmsEmnUZV2r5EYEiTfuZCnsngjStWHaWngFcyMkDo6Lz5FJuRK91NEP5huLTMtGWZaWPquxMTcDkfbZmVE5",
  "summary": "Transaction 3ZpDZWmsEmnUZV2r5EYEiTfuZCnsngjStWHaWngFcyMkDo6Lz5FJuRK91NEP5huLTMtGWZaWPquxMTcDkfbZmVE5 on solana succeeded in block 481948996. From H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS to DqsoaQA5AswKwEZYwmJxHvhG21BVm2RheP5NqAhDGqjn. Value: 0 SOL."
}
```

Independent check: independent getTransaction: fee payer H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS, slot 481948996, err null → MATCH

### T9. Solana: failed transaction → reverted

```
POST /tx
{"tx_hash":"3hAwEWKLY84iwe2nrZWHZkLuSzq2rDf3UcZKBEXnkWdH6VeFwt36jAsZRtNMh8mmxPExAdFB6q2wF76HRGzhjig6","chain":"solana"}
```
Result: **✅ pass**, HTTP 200, 261 ms

```json
{
  "tx_hash": "3hAwEWKLY84iwe2nrZWHZkLuSzq2rDf3UcZKBEXnkWdH6VeFwt36jAsZRtNMh8mmxPExAdFB6q2wF76HRGzhjig6",
  "chain": "solana",
  "status": "reverted",
  "from": "DtvmxrTACskMG2W8a6KXgSemUfvyNVeQTgfpJoGvMVKx",
  "to": "DtvmxrTACskMG2W8a6KXgSemUfvyNVeQTgfpJoGvMVKx",
  "block_number": 481949061,
  "value_eth": 0.0001,
  "value_native": 0.0001,
  "symbol": "SOL",
  "kind": "sol_transfer",
  "fee_native": 0.000005185,
  "block_time": "2026-12-15T21:01:24.000Z",
  "token_transfers": [
    {
      "mint": "So11111111111111111111111111111111111111112",
      "amount": 12014616566,
      "to": "DtvmxrTACskMG2W8a6KXgSemUfvyNVeQTgfpJoGvMVKx"
    },
    {
      "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      "amount": 670380313,
      "to": "EPUHjseXG3izk3MVUJ1PcyWT9xeBhtAnq8gUpq3j8Uni"
    },
    {
      "mint": "So11111111111111111111111111111111111111112",
      "amount": 12014616566,
      "to": "8FnX3xo2yYw3EUE6w3nQA4GfXGS9wpK6oj3veJpbFzLo"
    },
    {
      "mint": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      "amount": 670234203,
      "to": "DtvmxrTACskMG2W8a6KXgSemUfvyNVeQTgfpJoGvMVKx"
    }
  ],
  "error": "{\"InstructionError\":[7,{\"Custom\":6001}]}",
  "explorer_url": "https://solscan.io/tx/3hAwEWKLY84iwe2nrZWHZkLuSzq2rDf3UcZKBEXnkWdH6VeFwt36jAsZRtNMh8mmxPExAdFB6q2wF76HRGzhjig6",
  "summary": "Transaction 3hAwEWKLY84iwe2nrZWHZkLuSzq2rDf3UcZKBEXnkWdH6VeFwt36jAsZRtNMh8mmxPExAdFB6q2wF76HRGzhjig6 on solana FAILED (reverted) in block 481949061. From DtvmxrTACskMG2W8a6KXgSemUfvyNVeQTgfpJoGvMVKx to DtvmxrTACskMG2W8a6KXgSemUfvyNVeQTgfpJoGvMVKx. Value: 0.0001 SOL."
}
```

Independent check: independent getTransaction: fee payer DtvmxrTACskMG2W8a6KXgSemUfvyNVeQTgfpJoGvMVKx, slot 481949061, err {"InstructionError":[7,{"Custom":6001}]} → MATCH

### T10. Chain missing, base58 signature → Solana detected

```
POST /tx
{"tx_hash":"aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam"}
```
Result: **✅ pass**, HTTP 200, 275 ms

```json
{
  "tx_hash": "aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam",
  "chain": "solana",
  "status": "confirmed",
  "from": "H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS",
  "to": "Aq4MVmA5V9Qd2zyrz1DDeHbu2D9K1svmQmcFGQgEp6QB",
  "block_number": 481948974,
  "value_eth": 102.281013554,
  "value_native": 102.281013554,
  "symbol": "SOL",
  "kind": "sol_transfer",
  "fee_native": 0.000008,
  "block_time": "2026-12-15T21:01:05.000Z",
  "explorer_url": "https://solscan.io/tx/aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam",
  "summary": "Transaction aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam on solana succeeded in block 481948974. From H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS to Aq4MVmA5V9Qd2zyrz1DDeHbu2D9K1svmQmcFGQgEp6QB. Value: 102.281013554 SOL."
}
```

Independent check: independent getTransaction: fee payer H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS, slot 481948974, err null → MATCH

### T11. Chain missing, 0x hash → searched on ethereum, base and sepolia

```
POST /tx
{"tx_hash":"0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403"}
```
Result: **✅ pass**, HTTP 200, 794 ms

```json
{
  "tx_hash": "0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403",
  "chain": "base",
  "status": "confirmed",
  "from": "0x05c69c254e0508c2d495422d71844b83d288fee0",
  "to": "0xd6145b2d3f379919e8cdeda7b97e37c4b2ca9c40",
  "block_number": 70889152,
  "value_eth": 0.0934387065776091,
  "value_native": 0.0934387065776091,
  "symbol": "ETH",
  "gas_used": 144290,
  "explorer_url": "https://basescan.org/tx/0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403",
  "detected_chain": "base",
  "summary": "Transaction 0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403 on base succeeded in block 70889152. From 0x05c69c254e0508c2d495422d71844b83d288fee0 to 0xd6145b2d3f379919e8cdeda7b97e37c4b2ca9c40. Value: 0.0934387065776091 ETH."
}
```

Independent check: independent eth_getTransactionByHash/Receipt: from 0x05c69c254e0508c2d495422d71844b83d288fee0, block 70889152, value 0.09343870657760908, receipt status 0x1 → MATCH

### T12. Chain left empty ("") and Sepolia hash

```
POST /tx
{"tx_hash":"0x98b9bd84b18c825f798b836e65f66195763878a3f42c285a31c2ccebaa68fcaf","chain":""}
```
Result: **✅ pass**, HTTP 200, 425 ms

```json
{
  "tx_hash": "0x98b9bd84b18c825f798b836e65f66195763878a3f42c285a31c2ccebaa68fcaf",
  "chain": "sepolia",
  "status": "confirmed",
  "from": "0xa9e83e1529bad9e955c63f30ec7ca03a773a8f13",
  "to": "0xa9e83e1529bad9e955c63f30ec7ca03a773a8f13",
  "block_number": 12345229,
  "value_eth": 1e-14,
  "value_native": 1e-14,
  "symbol": "ETH",
  "gas_used": 12000,
  "explorer_url": "https://sepolia.etherscan.io/tx/0x98b9bd84b18c825f798b836e65f66195763878a3f42c285a31c2ccebaa68fcaf",
  "detected_chain": "sepolia",
  "summary": "Transaction 0x98b9bd84b18c825f798b836e65f66195763878a3f42c285a31c2ccebaa68fcaf on sepolia succeeded in block 12345229. From 0xa9e83e1529bad9e955c63f30ec7ca03a773a8f13 to 0xa9e83e1529bad9e955c63f30ec7ca03a773a8f13. Value: 1e-14 ETH."
}
```

Independent check: independent eth_getTransactionByHash/Receipt: from 0xa9e83e1529bad9e955c63f30ec7ca03a773a8f13, block 12345229, value 1e-14, receipt status 0x1 → MATCH

### T13. Valid-looking EVM hash that does not exist → status not_found (200)

```
POST /tx
{"tx_hash":"0xabababababababababababababababababababababababababababababababab","chain":"ethereum"}
```
Result: **✅ pass**, HTTP 200, 215 ms

```json
{
  "tx_hash": "0xabababababababababababababababababababababababababababababababab",
  "chain": "ethereum",
  "status": "not_found",
  "from": null,
  "to": null,
  "block_number": null,
  "value_eth": null,
  "checked_chains": [
    "ethereum",
    "base",
    "arbitrum",
    "optimism",
    "bsc",
    "sepolia"
  ],
  "unchecked_chains": [
    "polygon"
  ],
  "summary": "Transaction 0xabababababababababababababababababababababababababababababababab was not found on ethereum. It may not exist, or the node may have pruned it."
}
```

### T14. Valid-looking Solana signature that does not exist → not_found (200)

```
POST /tx
{"tx_hash":"DyXZZCSiBREJ8YZ5cULd7PVdKpbkhHvHJ7otbJmLJajJtRsyq1irMMqKimYeKvRmZ8Sc2qWLhKjYR4ekM8RSzkV","chain":"solana"}
```
Result: **✅ pass**, HTTP 200, 407 ms

```json
{
  "tx_hash": "DyXZZCSiBREJ8YZ5cULd7PVdKpbkhHvHJ7otbJmLJajJtRsyq1irMMqKimYeKvRmZ8Sc2qWLhKjYR4ekM8RSzkV",
  "chain": "solana",
  "status": "not_found",
  "from": null,
  "to": null,
  "block_number": null,
  "value_eth": null,
  "symbol": "SOL",
  "summary": "Transaction DyXZZCSiBREJ8YZ5cULd7PVdKpbkhHvHJ7otbJmLJajJtRsyq1irMMqKimYeKvRmZ8Sc2qWLhKjYR4ekM8RSzkV was not found on solana. It may not exist, or the node may have pruned it."
}
```

### T15. Failure: malformed hash

```
POST /tx
{"tx_hash":"0x1234","chain":"ethereum"}
```
Result: **✅ pass**, HTTP 400, 3 ms

```json
{
  "error": "invalid_tx_hash",
  "message": "Not a transaction id: expected 0x + 64 hex characters (EVM) or a base58 signature of 86-88 characters (Solana)."
}
```

### T16. Wrong chain (ethereum) for a Solana signature → the format wins, Solana answers

```
POST /tx
{"tx_hash":"aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam","chain":"ethereum"}
```
Result: **✅ pass**, HTTP 200, 227 ms

```json
{
  "tx_hash": "aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam",
  "chain": "solana",
  "status": "confirmed",
  "from": "H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS",
  "to": "Aq4MVmA5V9Qd2zyrz1DDeHbu2D9K1svmQmcFGQgEp6QB",
  "block_number": 481948974,
  "value_eth": 102.281013554,
  "value_native": 102.281013554,
  "symbol": "SOL",
  "kind": "sol_transfer",
  "fee_native": 0.000008,
  "block_time": "2026-12-15T21:01:05.000Z",
  "explorer_url": "https://solscan.io/tx/aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam",
  "summary": "Transaction aAwghoGpqFEENnvpFEdco5XRPEjqX3uERnYupHycYuzZXpgE2jcN4ArUrFPV8ygoGErmEfrBuqu8a388TYJzkam on solana succeeded in block 481948974. From H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS to Aq4MVmA5V9Qd2zyrz1DDeHbu2D9K1svmQmcFGQgEp6QB. Value: 102.281013554 SOL."
}
```

Independent check: independent getTransaction: fee payer H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS, slot 481948974, err null → MATCH

### T17. Unknown chain name (bitcoin) for a real Ethereum hash → searched on all chains, found on ethereum

```
POST /tx
{"tx_hash":"0x24939aea5527978b101b5247f4e221e0d2531ec3da41414e4fb1c511959103db","chain":"bitcoin"}
```
Result: **✅ pass**, HTTP 200, 333 ms

```json
{
  "tx_hash": "0x24939aea5527978b101b5247f4e221e0d2531ec3da41414e4fb1c511959103db",
  "chain": "ethereum",
  "status": "confirmed",
  "from": "0x95b285f143053419a1f51c9b2a34cc2d854910ee",
  "to": "0x23617e59a5925b2a4bf75d73ff6711cd0b29de85",
  "block_number": 26638220,
  "value_eth": 0,
  "value_native": 0,
  "symbol": "ETH",
  "gas_used": 266753,
  "explorer_url": "https://etherscan.io/tx/0x24939aea5527978b101b5247f4e221e0d2531ec3da41414e4fb1c511959103db",
  "detected_chain": "ethereum",
  "summary": "Transaction 0x24939aea5527978b101b5247f4e221e0d2531ec3da41414e4fb1c511959103db on ethereum succeeded in block 26638220. From 0x95b285f143053419a1f51c9b2a34cc2d854910ee to 0x23617e59a5925b2a4bf75d73ff6711cd0b29de85. Value: 0 ETH."
}
```

Independent check: independent eth_getTransactionByHash/Receipt: from 0x95b285f143053419a1f51c9b2a34cc2d854910ee, block 26638220, value 0, receipt status 0x1 → MATCH

### T19. Wrong chain asked (ethereum) for a Base hash → found on base, answer says so

```
POST /tx
{"tx_hash":"0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403","chain":"ethereum"}
```
Result: **✅ pass**, HTTP 200, 435 ms

```json
{
  "tx_hash": "0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403",
  "chain": "base",
  "status": "confirmed",
  "from": "0x05c69c254e0508c2d495422d71844b83d288fee0",
  "to": "0xd6145b2d3f379919e8cdeda7b97e37c4b2ca9c40",
  "block_number": 70889152,
  "value_eth": 0.0934387065776091,
  "value_native": 0.0934387065776091,
  "symbol": "ETH",
  "gas_used": 144290,
  "explorer_url": "https://basescan.org/tx/0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403",
  "detected_chain": "base",
  "asked_chain": "ethereum",
  "summary": "Transaction 0xe4c1e5492f35aa32e825eee0ef53e812eaa2f310abb0559268e44fe842cfe403 on base succeeded in block 70889152. From 0x05c69c254e0508c2d495422d71844b83d288fee0 to 0xd6145b2d3f379919e8cdeda7b97e37c4b2ca9c40. Value: 0.0934387065776091 ETH."
}
```

Independent check: independent eth_getTransactionByHash/Receipt: from 0x05c69c254e0508c2d495422d71844b83d288fee0, block 70889152, value 0.09343870657760908, receipt status 0x1 → MATCH

### T18. Failure: tx_hash missing

```
POST /tx
{"chain":"ethereum"}
```
Result: **✅ pass**, HTTP 400, 2 ms

```json
{
  "error": "missing_field",
  "message": "\"tx_hash\" is required."
}
```

