export type Verdict = 'SAFE' | 'CAREFUL' | 'SCAM';
export type CheckKind = 'LINK' | 'CLAIM' | 'PAYMENT' | 'REVIEW' | 'IMAGE' | 'WALLET';
export type Receipt = { intent: string; minerId: string; costUsd: number; signalHash: string; receiptHash?: string; round: 1 | 2 };
/** Wallet X-ray (Solana). One plain sentence per finding; level reuses the verdict colours. */
export type WalletFinding = { id: 'tokens' | 'approvals' | 'concentration' | 'sweeps'; level: Verdict; text: string };
export type WalletXray = {
  address: string; sol: number; totalUsd: number | null; tokenCount: number; unpricedCount: number;
  top: { symbol: string; name: string; mint: string; amount: number; usd: number | null; known: boolean }[];
  /** The top 3 findings, worst first. */
  findings: WalletFinding[];
  /** What we tried on Telegraph for Solana: which intents answered with real data. */
  telegraph: { intent: string; what: string; status: 'used' | 'no-usable-answer' | 'not-needed'; note?: string }[];
};
export type CheckResult = {
  id: string; kind: CheckKind; input: string;
  verdict: Verdict; reasons: string[]; // max 3
  officialCheck: { status: 'FOUND' | 'CLOSE' | 'NOT_FOUND'; links: string[]; officialSite?: string; officialHandle?: string };
  details: {
    sources: string[]; miners: string[]; receipts: Receipt[]; totalCostUsd: number; cached: boolean;
    /** Claims (3) and reviews (2): real URLs returned by miners, never invented. */
    sourceLinks?: string[];
    /** Payments: label/value lines to show (Network, Status, From, To, Type, Amount). Images: what was found. */
    facts?: { label: string; value: string }[];
    /** Wallet X-ray only. */
    wallet?: WalletXray;
  };
  createdAt: number;
};
