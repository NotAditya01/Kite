# Kite

**Revenue-based USDC working capital advances on Solana Devnet with automated checkout split repayment.**

Zero fixed monthly EMI Â· **5.0% flat protocol fee** Â· **Exact payoff cap** Â· **100% automatic merchant pass-through once repaid**

> **Hackathon:** Dev3pack Global Hackathon (Nov 27â€“29, 2026) â€” Open Source, Solana Devnet  
> **Tracks:** Best App Overall on Solana Â· Best DeFi App on Solana Â· Best Solana app powered by Pollar Â· Best Solana app using Firecrawl  
> **Deployed Devnet Program ID:** [`9ka46GuVNqdLggFQAYaCyRU4MiRBwmtRoUi6Kq7pDV4f`](https://explorer.solana.com/address/9ka46GuVNqdLggFQAYaCyRU4MiRBwmtRoUi6Kq7pDV4f?cluster=devnet) (Anchor `0.30.1`)  
> **Live Demo URL:** [https://kite-three-omega.vercel.app](https://kite-three-omega.vercel.app)  
> **Demo Video URL:** [https://youtu.be/kmgli0W4V90](https://youtu.be/kmgli0W4V90)

---

## Overview

Early-stage SaaS founders and digital merchants face a working-capital trap: traditional business loans demand fixed monthly EMIs regardless of cash-flow seasonality, while equity dilution is expensive for short-term growth spend.

**Kite** solves this directly on Solana Devnet by combining **AI-assisted underwriting** with an **enforced on-chain checkout revenue-split vault**:

1. **Underwrite & Verify (Firecrawl + 3-Gate Verification):** Founders scan their public SaaS pricing page via Firecrawl (`/api/underwrite`) for a transparent 0â€“100 commercial score, then complete three cryptographic verification gates (Domain Ownership, Read-Only Revenue Proof, and Solo-Founder KYC) to set a verified credit limit on-chain via `update_credit_limit`.
2. **Draw Instant USDC Working Capital:** Registered merchants draw up to their verified `credit_limit` from the protocol `LenderPool` in a single transaction (`request_advance`) with a **5.0% flat protocol fee** (`default_fee_bps = 500`) and **zero fixed monthly payment schedule**.
3. **Auto-Repay From Every Customer Checkout:** Customers pay at `/pay/[merchant]` via either a Solana wallet (**Path A:** direct atomic `pay_checkout`) or a Pollar Email/Google embedded wallet (**Path B:** transfer to `escrow_usdc_ata` + permissionless `settle_split` crank). Every payment splits atomically between `pool_usdc_ata` and `merchant_pollar_usdc_ata` according to `repayment_bps` (1%â€“50%), capped strictly at `remaining_debt` so a merchant never overpays. Once `remaining_debt` reaches `0`, 100% of every future sale routes directly to the merchant.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Users["Founder & Customer"]
        F["Founder (Phantom / Solflare / Pollar Wallet)"]
        C["Customer (Wallet Adapter or Pollar Email/Google)"]
    end

    subgraph App["Next.js App & Server APIs (app/)"]
        UI["Frontend Routes (/, /dashboard/*, /pay/[merchant])"]
        UW["POST /api/underwrite + /api/verify/* (Firecrawl v1 Scrape & 3-Gate Verification)"]
        PL["Pollar SDK v0.12 (sdk.api.pollar.xyz/v3 & /v3/tokens/verify)"]
        FS["POST /api/faucet & POST /api/settle (Devnet kUSDC Faucet & Settle Relayer)"]
    end

    subgraph Solana["Solana Devnet (kite_vault â€” Anchor 0.30.1)"]
        PROG["kite_vault Program (9ka46GuVNqdLggFQAYaCyRU4MiRBwmtRoUi6Kq7pDV4f)"]
        LP["LenderPool PDA [lender_pool] + pool_usdc_ata"]
        MV["MerchantVault PDA [merchant, merchant_authority]"]
        ESC["Escrow ATA (escrow_usdc_ata owned by MerchantVault PDA)"]
        MPW["Merchant Payout ATA (merchant_pollar_usdc_ata)"]
    end

    F --> UI
    C --> UI

    UI --> UW
    UI --> PL
    UI --> FS

    UW -->|"Admin-signed update_credit_limit"| PROG
    UI -->|"register_merchant / request_advance / repay_advance"| PROG
    UI -->|"Path A: direct atomic pay_checkout"| PROG
    PL -->|"Path B: kUSDC transfer to Escrow ATA"| ESC
    FS -->|"Permissionless settle_split crank"| PROG

    PROG -->|"Disburse advance & collect lender share"| LP
    PROG -->|"Track debt, credit limit & repayment_bps"| MV
    ESC -->|"PDA-signed split settlement"| LP
    ESC -->|"PDA-signed merchant remainder"| MPW
    PROG -->|"Atomic merchant share"| MPW
```

### Dual-Path Checkout Repayment

| Path | Customer Experience | On-Chain Mechanism | Settlement Flow |
| :--- | :--- | :--- | :--- |
| **Path A (Direct Wallet)** | Phantom / Solflare via Solana Wallet Adapter | `pay_checkout(amount)` | Customer signs one atomic SPL transfer split directly from `payer_usdc_ata` to `pool_usdc_ata` and `merchant_pollar_usdc_ata`. |
| **Path B (Pollar Embedded)** | Email / Google sign-in via Pollar SDK v0.12 | Transfer to `escrow_usdc_ata` â†’ `settle_split()` | Customer's Pollar embedded Solana wallet sends kUSDC to the merchant's PDA-owned `escrow_usdc_ata`; `/api/settle` (or any permissionless cranker) invokes `settle_split`, draining escrow with the exact same `compute_split` cap. |

---

## On-Chain Protocol (`programs/kite_vault`)

- **Framework:** Anchor `0.30.1` (`programs/kite_vault/src/lib.rs`)
- **Cluster:** Solana Devnet
- **Program ID:** `9ka46GuVNqdLggFQAYaCyRU4MiRBwmtRoUi6Kq7pDV4f`
- **Token Precision:** 6-decimal SPL USDC / Devnet kUSDC (`BPS_DENOMINATOR = 10_000`)

### PDA & Account Reference

| Account / PDA | Seeds | Space | Purpose & Key State Fields |
| :--- | :--- | :--- | :--- |
| **`LenderPool`** | `["lender_pool"]` | `128` bytes | Global liquidity pool state & PDA authority for `pool_usdc_ata`. Stores `admin`, `usdc_mint`, `total_deposited`, `total_disbursed`, `total_repaid`, `default_fee_bps`, `bump`. |
| **`MerchantVault`** | `["merchant", merchant_authority]` | `144` bytes | Per-merchant credit line, repayment schedule & PDA authority for `escrow_usdc_ata`. Stores `merchant_authority`, `merchant_pollar_wallet`, `credit_limit`, `remaining_debt`, `total_volume`, `total_repaid`, `repayment_bps`, `is_active`, `bump`. |
| **`pool_usdc_ata`** | ATA(`LenderPool`, `usdc_mint`) | SPL Token | Holds protocol USDC liquidity for advances and receives lender repayment splits. |
| **`escrow_usdc_ata`** | ATA(`MerchantVault`, `usdc_mint`) | SPL Token | Receives Path B (Pollar) customer payments prior to permissionless `settle_split` settlement. |

### Instruction Reference

| Instruction | Signer | Arguments | Behavior & Guardrails | Emitted Events |
| :--- | :--- | :--- | :--- | :--- |
| `init_pool` | `admin` | `default_fee_bps: u16` | Initializes `LenderPool` PDA and `pool_usdc_ata`. Enforces `default_fee_bps <= 2000` (500 = 5.0% flat fee). | â€” |
| `fund_pool` | `funder` | `amount: u64` | Transfers USDC (`amount > 0`) from `funder_usdc_ata` to `pool_usdc_ata` and updates `total_deposited`. | â€” |
| `register_merchant` | `merchant_authority` | `merchant_pollar_wallet: Pubkey`, `credit_limit: u64`, `repayment_bps: u16` | Initializes `MerchantVault` PDA and `escrow_usdc_ata`. Enforces `repayment_bps` in `100..=5000` (1%â€“50%). | â€” |
| `request_advance` | `merchant_authority` | `amount: u64` | Disburses `amount` from `pool_usdc_ata` to `merchant_pollar_usdc_ata`. Sets `remaining_debt = amount + floor(amount * default_fee_bps / 10_000)`. Requires `is_active`, `remaining_debt == 0`, `amount <= credit_limit`, and sufficient pool balance. | `AdvanceDisbursed` |
| `pay_checkout` | `payer` | `amount: u64` | Path A direct atomic split from `payer_usdc_ata` into `pool_usdc_ata` (`lender_share`) and `merchant_pollar_usdc_ata` (`merchant_share`). | `CheckoutPaid`, `DebtCleared` (when debt hits `0`) |
| `settle_split` | `cranker` (permissionless) | *(none)* | Path B permissionless crank. Splits full `escrow_usdc_ata.amount` via `MerchantVault` PDA signer into `pool_usdc_ata` and `merchant_pollar_usdc_ata`. | `CheckoutPaid`, `DebtCleared` (when debt hits `0`) |
| `update_credit_limit` | `admin` (`has_one = admin`) | `new_credit_limit: u64` | Updates `merchant_vault.credit_limit` on-chain after 3-Gate Verification & Firecrawl underwriting succeed. | â€” |
| `repay_advance` | `payer` | `amount: u64` | Direct manual repayment from `payer_usdc_ata` to `pool_usdc_ata`. Caps transfer at `amount.min(remaining_debt)`. | `AdvanceRepaid`, `DebtCleared` (when debt hits `0`) |

### Exact Split & Payoff Cap Logic (`compute_split`)

Every checkout (`pay_checkout` and `settle_split`) executes the exact same checked-integer formula:

```text
if remaining_debt == 0:
    lender_share   = 0
    merchant_share = amount            // 100% pass-through
else:
    raw_lender     = floor((amount * repayment_bps) / 10_000)
    lender_share   = min(raw_lender, remaining_debt)   // exact payoff cap
    merchant_share = amount - lender_share
```

---

## Partner Integrations

### Pollar SDK v0.12 (`@pollar/core`, `@pollar/react`)

Kite integrates Pollar across both client and server workflows:

- **Embedded Solana Wallets (Email / Google):** Configured in `app/src/components/providers.tsx` using `PollarClient` and `PollarProvider` against `https://sdk.api.pollar.xyz/v3`, enabling founders and customers to authenticate with Email or Google without installing a browser extension.
- **Path B Escrow Checkout (`/pay/[merchant]`):** Customers authenticated with Pollar send kUSDC directly from their embedded Solana wallet to the merchant's `escrow_usdc_ata`, then `/api/settle` triggers the permissionless `settle_split` instruction to split funds atomically on-chain.
- **Fiat Off-Ramp Preview (SPEI / ACH / PIX):** Inside `/dashboard/capital`, founders can launch the Pollar Ramp cash-out preview (`Cash Out via Pollar Ramp`) for settling USDC proceeds to **SPEI**, **ACH**, and **PIX** rails.
- **Server-Side Token Verification (`/api/verify/kyc`):** When a `pollarAccessToken` is supplied alongside `POLLAR_SECRET_KEY`, Kite verifies the session against Pollar's server endpoint (`POST /v3/tokens/verify`) to upgrade Gate 3 KYC verification to `pollar` mode.

### Firecrawl + 3-Gate Verification (`/api/underwrite`, `/api/verify/*`)

Kite uses **Firecrawl** (`https://api.firecrawl.dev/v1/scrape`) as Step 0 of an automated, SSRF-hardened underwriting pipeline before writing any credit line on-chain:

- **Step 0 â€” Firecrawl SaaS Pricing Scan (`POST /api/underwrite`):** Validates public HTTP/HTTPS URLs (blocking localhost and RFC1918/private IP ranges), scrapes main-content markdown via Firecrawl, and computes a deterministic **0â€“100 score** across five itemized signals:
  1. Live product clarity (`0â€“20 pts`)
  2. Pricing tier architecture (`0â€“25 pts`)
  3. Published USD pricing (`0â€“20 pts`)
  4. Recurring revenue & billing cues (`0â€“20 pts`)
  5. Docs, security & trust signals (`0â€“15 pts`)
  - Maps score to a suggested credit line of `$1,000â€“$10,000` kUSDC in `$500` steps. Without completed gates, returns `estimateOnly: true` without touching on-chain state.
- **3-Gate Verification** *(stateless HMAC-SHA256 tokens with 1-hour TTL bound to `merchantAuthority` + gate)*:
  - **Gate 1 â€” Domain Ownership (`POST /api/verify/domain`):** Verifies a deterministic `kite-verify=<12-hex>` challenge via **DNS TXT record**, **`https://<domain>/.well-known/kite.txt`**, or **`<meta name="kite-verify" content="..." />`** (plus Devnet sandbox mode).
  - **Gate 2 â€” Read-Only Revenue Proof (`POST /api/verify/revenue`):** Zero-persistence 30-day USD revenue verification supporting **Dodo Payments**, **Stripe**, **Lemon Squeezy**, **Polar**, and **Sandbox**; discards API keys immediately in memory and computes `starterCapUsdc = min(10_000, max(1_000, floor((30d_rev * 0.5) / 500) * 500))`.
  - **Gate 3 â€” Solo-Founder KYC (`POST /api/verify/kyc`):** Validates solo-founder identity fields (full name, country, government ID last 4) with Pollar `/v3/tokens/verify` support or Devnet solo-KYC fallback.
- **On-Chain Credit Update:** Once all 3 gate tokens pass verification, `POST /api/underwrite` computes `finalLimitUsdc = min(suggestedLimitUsdc, starterCapUsdc)` and submits an admin-signed `update_credit_limit` transaction to Solana Devnet.

---

## Application Routes & Server APIs

### Frontend Routes (`app/src/app`)

| Route | Purpose |
| :--- | :--- |
| `/` | Landing page, live split workbench, and protocol architecture overview |
| `/dashboard` | Founder Treasury Overview â€” live Devnet KPIs, 3-Gate verification status, shareable checkout link, and recent activity |
| `/dashboard/capital` | Firecrawl Step 0 scan, 3-Gate Verification wizard, Devnet kUSDC faucet, Pollar SPEI/ACH/PIX off-ramp preview, vault registration, advance draw, and direct repayment |
| `/dashboard/split-engine` | Interactive on-chain floor-division split simulator, checkout link builder, and verified Devnet PDA/ATA account inspector |
| `/dashboard/ledger` | Confirmed Solana Devnet transaction history and session audit trail |
| `/pay/[merchant]` | Public hosted customer checkout supporting Path A (`pay_checkout`) and Path B (Pollar embedded wallet â†’ `escrow_usdc_ata` â†’ `settle_split`) |

### Next.js API Routes (`app/src/app/api`)

| Endpoint | Method | Role |
| :--- | :--- | :--- |
| `/api/underwrite` | `POST` | Firecrawl v1 scrape + deterministic SaaS scoring; enforces all 3 HMAC gate tokens before signing `update_credit_limit` on Devnet |
| `/api/verify/domain` | `POST` | Gate 1 â€” live DNS TXT / `.well-known/kite.txt` / `<meta>` verification (or sandbox) |
| `/api/verify/revenue` | `POST` | Gate 2 â€” ephemeral read-only 30-day revenue check (Dodo, Stripe, Lemon Squeezy, Polar, Sandbox) |
| `/api/verify/kyc` | `POST` | Gate 3 â€” solo-founder KYC check + optional Pollar `/v3/tokens/verify` verification |
| `/api/faucet` | `POST` | Mints Devnet kUSDC (default `1,000`, max `10,000` per request) to any valid Solana public key |
| `/api/settle` | `POST` | Permissionless relayer that cranks `settle_split` for a merchant's pending `escrow_usdc_ata` balance |

---

## Getting Started

### Prerequisites

- **Solana CLI** & **Anchor CLI `0.30.1`** + Rust toolchain (for building and testing `kite_vault`)
- **Node.js 20+** and **Yarn** / **npm**

### 1. Run On-Chain Anchor Tests (Repo Root)

```bash
yarn install
anchor test
```

`tests/kite_vault.ts` executes 8 end-to-end Mocha/Chai test suites against a local validator:
1. `init_pool` & `fund_pool` (10,000 USDC liquidity deposit)
2. `register_merchant` & `request_advance` (500 USDC limit, 2000 bps â†’ 500 USDC received, 525 USDC debt with 5.0% flat fee)
3. `pay_checkout` Path A (100 USDC â†’ +20 pool, +80 merchant, 505 USDC remaining debt)
4. `settle_split` Path B (100 USDC to `escrow_usdc_ata` â†’ permissionless `settle_split` â†’ +20 pool, +80 merchant, 0 escrow, 485 USDC debt)
5. Final payoff cap (100 USDC payment when debt is 10 USDC â†’ +10 pool, +90 merchant, 0 debt, `DebtCleared` emitted)
6. Post-payoff 100% pass-through (100 USDC payment when debt is 0 â†’ 0 pool, +100 merchant)
7. Negative/security checks (unauthorized signer, over-limit advance, invalid bps) & admin `update_credit_limit`
8. `repay_advance` (partial repay, overpay cap, `DebtCleared` event, rejects `NoActiveDebt` & `InvalidAmount`)

### 2. Run the Next.js Application (`app/`)

```bash
cd app && cp .env.example .env.local && npm install && npm run dev
```

Open `http://localhost:3000` in your browser. To verify TypeScript types and run a production build:

```bash
cd app
npm run typecheck
npm run build
```

### Environment Variables (`app/.env.example`)

Copy `app/.env.example` to `app/.env.local` and supply your own Devnet values (never commit `.env.local` or real secret keys):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | Yes | Solana Devnet RPC endpoint (default: `https://api.devnet.solana.com`) |
| `NEXT_PUBLIC_KITE_PROGRAM_ID` | Yes | Deployed `kite_vault` Anchor program ID (`9ka46GuVNqdLggFQAYaCyRU4MiRBwmtRoUi6Kq7pDV4f`) |
| `NEXT_PUBLIC_KUSDC_MINT` | Yes | Devnet kUSDC SPL token mint address (6 decimals) |
| `NEXT_PUBLIC_POLLAR_PROJECT_ID` | Yes | Pollar SDK v0.12 project API key passed to `PollarProvider` |
| `NEXT_PUBLIC_POLLAR_API_KEY` | Optional | Alternative alias for the Pollar SDK API key |
| `NEXT_PUBLIC_POLLAR_BASE_URL` | Optional | Custom Pollar SDK base URL override (SDK default: `https://sdk.api.pollar.xyz/v3`) |
| `FAUCET_SECRET_KEY` | Server | Devnet kUSDC mint authority secret key (64-byte JSON array or base58) for `POST /api/faucet` |
| `SETTLE_RELAYER_SECRET_KEY` | Optional | Dedicated Devnet relayer secret key for `POST /api/settle` (falls back to `FAUCET_SECRET_KEY`) |
| `FIRECRAWL_API_KEY` | Server | Firecrawl API key used by `POST /api/underwrite` to scrape startup pricing pages |
| `KITE_ADMIN_SECRET_KEY` | Server | Devnet admin keypair matching `LenderPool.admin` to sign `update_credit_limit` (also signs HMAC gate tokens unless `VERIFICATION_HMAC_SECRET` is set) |

---

## Repository Structure

```text
.
â”œâ”€â”€ Anchor.toml                 # Anchor 0.30.1 config & Devnet program ID
â”œâ”€â”€ Cargo.toml                  # Rust workspace manifest
â”œâ”€â”€ programs/
â”‚   â””â”€â”€ kite_vault/src/lib.rs   # Solana Anchor program (PDAs, 8 instructions, events, errors)
â”œâ”€â”€ tests/
â”‚   â””â”€â”€ kite_vault.ts           # 8-suite Anchor integration & security test suite
â”œâ”€â”€ patches/                    # Local Anchor workspace patch
â””â”€â”€ app/                        # Next.js 15 + React 19 + Tailwind CSS v4 frontend & APIs
    â”œâ”€â”€ .env.example            # Environment template (no secrets)
    â””â”€â”€ src/
        â”œâ”€â”€ app/                # App Router pages & /api/* server routes
        â”œâ”€â”€ components/         # Dashboard, checkout, underwriting & Pollar UI components
        â”œâ”€â”€ hooks/              # On-chain dashboard & checkout state hooks
        â”œâ”€â”€ idl/                # Generated kite_vault Anchor IDL & types
        â””â”€â”€ lib/                # Program helpers, Firecrawl scorer & 3-Gate verification
```

---

## Hackathon Build Log & Current Scope

- **Built during Dev3pack Global Hackathon (Nov 27–29, 2026):** kite_vault Anchor 0.30.1 program (8 instructions, 8/8 passing tests), Next.js 15 Founder Dashboard & /pay/[merchant] dual-rail checkout, Pollar SDK v0.12 integration, and Firecrawl + 3-Gate Auto-Underwriting (update_credit_limit).
- **Devnet Scope & Honest Limits:**
  - All on-chain flows run on **Solana Devnet** with test kUSDC (6 decimals) mintable via /api/faucet.
  - **Pollar Ramp (SPEI · ACH · PIX)** is a Devnet preview UI; live fiat settlement requires mainnet Pollar Ramp credentials.
  - **3-Gate Verification** supports both live checks (DNS TXT / .well-known/kite.txt / <meta>, Stripe / Dodo / Lemon Squeezy / Polar read-only revenue, Pollar /v3/tokens/verify) and **Devnet Sandbox** mode for frictionless judging.
---

## License

Open Source â€” built for the **Dev3pack Global Hackathon (Nov 27â€“29, 2026)**.
