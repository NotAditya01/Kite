import {
  AnchorProvider,
  BN,
  type IdlAccounts,
  Program,
  type Provider,
} from "@coral-xyz/anchor";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  getAccount,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import {
  type Connection,
  PublicKey,
  SystemProgram,
  type Transaction,
  type TransactionInstruction,
  type VersionedTransaction,
} from "@solana/web3.js";
import kiteVaultIdl from "@/idl/kite_vault.json";
import type { KiteVault } from "@/idl/kite_vault";

export const DEFAULT_KITE_PROGRAM_ID =
  "9ka46GuVNqdLggFQAYaCyRU4MiRBwmtRoUi6Kq7pDV4f";

export const KUSDC_DECIMALS = 6;
export const BPS_DENOMINATOR = 10_000n;

const TEXT_ENCODER = new TextEncoder();
export const LENDER_POOL_SEED = TEXT_ENCODER.encode("lender_pool");
export const MERCHANT_SEED = TEXT_ENCODER.encode("merchant");

export type KiteVaultProgram = Program<KiteVault>;
export type LenderPoolAccount = IdlAccounts<KiteVault>["lenderPool"];
export type MerchantVaultAccount = IdlAccounts<KiteVault>["merchantVault"];

export interface AnchorWalletLike {
  publicKey: PublicKey;
  signTransaction<T extends Transaction | VersionedTransaction>(
    tx: T
  ): Promise<T>;
  signAllTransactions<T extends Transaction | VersionedTransaction>(
    txs: T[]
  ): Promise<T[]>;
}

/**
 * Resolves the configured Kite Vault program ID from NEXT_PUBLIC_KITE_PROGRAM_ID,
 * falling back to the Devnet deployment address in the IDL.
 */
export function getKiteProgramId(): PublicKey {
  const envId = process.env.NEXT_PUBLIC_KITE_PROGRAM_ID?.trim();
  return new PublicKey(envId || kiteVaultIdl.address || DEFAULT_KITE_PROGRAM_ID);
}

/**
 * Resolves the configured kUSDC mint address from NEXT_PUBLIC_KUSDC_MINT.
 */
export function getKusdcMint(): PublicKey {
  const envMint = process.env.NEXT_PUBLIC_KUSDC_MINT?.trim();
  if (!envMint) {
    throw new Error("NEXT_PUBLIC_KUSDC_MINT is not configured");
  }
  return new PublicKey(envMint);
}

/**
 * Creates a typed Anchor Program instance for kite_vault.
 * Accepts either a full AnchorProvider, a read-only { connection } Provider,
 * or a Connection + wallet pair via `createKiteProgramFromWallet`.
 */
export function getKiteProgram(
  provider: Provider,
  programId: PublicKey = getKiteProgramId()
): KiteVaultProgram {
  const idlWithAddress = {
    ...kiteVaultIdl,
    address: programId.toBase58(),
  } as unknown as KiteVault;

  return new Program<KiteVault>(idlWithAddress, provider);
}

/**
 * Creates a read-only Anchor Program instance backed only by a Solana Connection.
 */
export function getReadonlyKiteProgram(
  connection: Connection,
  programId: PublicKey = getKiteProgramId()
): KiteVaultProgram {
  return getKiteProgram({ connection }, programId);
}

/**
 * Creates a writable Anchor Program instance backed by a Connection and wallet signer.
 */
export function createKiteProgramFromWallet(
  connection: Connection,
  wallet: AnchorWalletLike,
  programId: PublicKey = getKiteProgramId()
): KiteVaultProgram {
  const provider = new AnchorProvider(connection, wallet, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  return getKiteProgram(provider, programId);
}

// ---------------------------------------------------------------------------
// PDA & ATA helpers
// ---------------------------------------------------------------------------

/**
 * Derives the global LenderPool PDA: seeds = [b"lender_pool"].
 */
export function findLenderPoolPda(
  programId: PublicKey = getKiteProgramId()
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync([LENDER_POOL_SEED], programId);
}

/**
 * Derives a merchant's MerchantVault PDA: seeds = [b"merchant", merchant_authority].
 */
export function findMerchantVaultPda(
  merchantAuthority: PublicKey,
  programId: PublicKey = getKiteProgramId()
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [MERCHANT_SEED, merchantAuthority.toBytes()],
    programId
  );
}

/**
 * Derives the LenderPool's associated kUSDC token account.
 */
export function getPoolUsdcAta(
  usdcMint: PublicKey,
  lenderPoolPda: PublicKey = findLenderPoolPda()[0]
): PublicKey {
  return getAssociatedTokenAddressSync(usdcMint, lenderPoolPda, true);
}

/**
 * Derives a MerchantVault's escrow associated kUSDC token account.
 */
export function getMerchantEscrowUsdcAta(
  usdcMint: PublicKey,
  merchantVaultPda: PublicKey
): PublicKey {
  return getAssociatedTokenAddressSync(usdcMint, merchantVaultPda, true);
}

/**
 * Derives any wallet's associated kUSDC token account.
 * allowOwnerOffCurve defaults to true so both standard ed25519 wallets and
 * smart/PDA wallets work without throwing TokenOwnerOffCurveError.
 */
export function getWalletUsdcAta(
  usdcMint: PublicKey,
  owner: PublicKey,
  allowOwnerOffCurve = true
): PublicKey {
  return getAssociatedTokenAddressSync(usdcMint, owner, allowOwnerOffCurve);
}

// ---------------------------------------------------------------------------
// Amount & revenue split math helpers
// ---------------------------------------------------------------------------

/**
 * Converts a human-readable kUSDC amount (e.g. 100.5) to base units (u64 BN, 6 decimals).
 */
export function usdcToBaseUnits(amount: number | string): BN {
  const parsed = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Invalid kUSDC amount: ${amount}`);
  }
  return new BN(Math.round(parsed * 10 ** KUSDC_DECIMALS).toString());
}

/**
 * Converts base units (BN | bigint | number) to human-readable kUSDC.
 */
export function baseUnitsToUsdc(amount: BN | bigint | number): number {
  const raw =
    typeof amount === "bigint"
      ? Number(amount)
      : typeof amount === "number"
        ? amount
        : Number(amount.toString());
  return raw / 10 ** KUSDC_DECIMALS;
}

/**
 * Mirrors the on-chain `compute_split` logic (exact integer floor division +
 * final payoff cap so remainingDebt is never overpaid).
 */
export function computeRevenueSplit(
  amount: bigint,
  remainingDebt: bigint,
  repaymentBps: number
): { lenderShare: bigint; merchantShare: bigint } {
  if (remainingDebt <= 0n || amount <= 0n) {
    return { lenderShare: 0n, merchantShare: amount };
  }
  const rawLenderShare = (amount * BigInt(repaymentBps)) / BPS_DENOMINATOR;
  const lenderShare =
    rawLenderShare < remainingDebt ? rawLenderShare : remainingDebt;
  const merchantShare = amount - lenderShare;
  return { lenderShare, merchantShare };
}

// ---------------------------------------------------------------------------
// Typed account fetchers
// ---------------------------------------------------------------------------

export async function fetchLenderPool(
  program: KiteVaultProgram
): Promise<LenderPoolAccount | null> {
  const [lenderPoolPda] = findLenderPoolPda(program.programId);
  return program.account.lenderPool.fetchNullable(lenderPoolPda);
}

export async function fetchMerchantVault(
  program: KiteVaultProgram,
  merchantAuthority: PublicKey
): Promise<MerchantVaultAccount | null> {
  const [merchantVaultPda] = findMerchantVaultPda(
    merchantAuthority,
    program.programId
  );
  return program.account.merchantVault.fetchNullable(merchantVaultPda);
}

export async function fetchMerchantVaultByPda(
  program: KiteVaultProgram,
  merchantVaultPda: PublicKey
): Promise<MerchantVaultAccount | null> {
  return program.account.merchantVault.fetchNullable(merchantVaultPda);
}

export async function fetchAllMerchantVaults(
  program: KiteVaultProgram
): Promise<Array<{ publicKey: PublicKey; account: MerchantVaultAccount }>> {
  return program.account.merchantVault.all();
}

export async function fetchUsdcBalance(
  connection: Connection,
  tokenAccount: PublicKey
): Promise<bigint> {
  try {
    const account = await getAccount(connection, tokenAccount);
    return account.amount;
  } catch {
    return 0n;
  }
}

// ---------------------------------------------------------------------------
// Instruction builders
// ---------------------------------------------------------------------------

export interface RegisterMerchantParams {
  merchantAuthority: PublicKey;
  merchantPollarWallet: PublicKey;
  usdcMint: PublicKey;
  /** Credit limit in base units (6 decimals). */
  creditLimit: BN;
  /** Revenue repayment split in basis points (100..=5000, e.g. 2000 = 20%). */
  repaymentBps: number;
}

export async function buildRegisterMerchantIx(
  program: KiteVaultProgram,
  params: RegisterMerchantParams
): Promise<TransactionInstruction> {
  const [lenderPool] = findLenderPoolPda(program.programId);
  const [merchantVault] = findMerchantVaultPda(
    params.merchantAuthority,
    program.programId
  );
  const escrowUsdcAta = getMerchantEscrowUsdcAta(
    params.usdcMint,
    merchantVault
  );

  return program.methods
    .registerMerchant(
      params.merchantPollarWallet,
      params.creditLimit,
      params.repaymentBps
    )
    .accountsStrict({
      merchantAuthority: params.merchantAuthority,
      lenderPool,
      merchantVault,
      usdcMint: params.usdcMint,
      escrowUsdcAta,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

export interface RequestAdvanceParams {
  merchantAuthority: PublicKey;
  merchantPollarWallet: PublicKey;
  usdcMint: PublicKey;
  /** Advance principal in base units (6 decimals). */
  amount: BN;
}

export async function buildRequestAdvanceIx(
  program: KiteVaultProgram,
  params: RequestAdvanceParams
): Promise<TransactionInstruction> {
  const [lenderPool] = findLenderPoolPda(program.programId);
  const [merchantVault] = findMerchantVaultPda(
    params.merchantAuthority,
    program.programId
  );
  const poolUsdcAta = getPoolUsdcAta(params.usdcMint, lenderPool);
  const merchantPollarUsdcAta = getWalletUsdcAta(
    params.usdcMint,
    params.merchantPollarWallet
  );

  return program.methods
    .requestAdvance(params.amount)
    .accountsStrict({
      merchantAuthority: params.merchantAuthority,
      lenderPool,
      merchantVault,
      usdcMint: params.usdcMint,
      merchantPollarWallet: params.merchantPollarWallet,
      poolUsdcAta,
      merchantPollarUsdcAta,
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

export interface PayCheckoutParams {
  payer: PublicKey;
  merchantAuthority: PublicKey;
  merchantPollarWallet: PublicKey;
  usdcMint: PublicKey;
  /** Checkout gross amount in base units (6 decimals). */
  amount: BN;
  payerUsdcAta?: PublicKey;
  merchantPollarUsdcAta?: PublicKey;
}

export async function buildPayCheckoutIx(
  program: KiteVaultProgram,
  params: PayCheckoutParams
): Promise<TransactionInstruction> {
  const [lenderPool] = findLenderPoolPda(program.programId);
  const [merchantVault] = findMerchantVaultPda(
    params.merchantAuthority,
    program.programId
  );
  const payerUsdcAta =
    params.payerUsdcAta ?? getWalletUsdcAta(params.usdcMint, params.payer);
  const poolUsdcAta = getPoolUsdcAta(params.usdcMint, lenderPool);
  const merchantPollarUsdcAta =
    params.merchantPollarUsdcAta ??
    getWalletUsdcAta(params.usdcMint, params.merchantPollarWallet);

  return program.methods
    .payCheckout(params.amount)
    .accountsStrict({
      payer: params.payer,
      lenderPool,
      merchantVault,
      payerUsdcAta,
      poolUsdcAta,
      merchantPollarUsdcAta,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

export interface SettleSplitParams {
  cranker: PublicKey;
  merchantAuthority: PublicKey;
  merchantPollarWallet: PublicKey;
  usdcMint: PublicKey;
  merchantPollarUsdcAta?: PublicKey;
}

export async function buildSettleSplitIx(
  program: KiteVaultProgram,
  params: SettleSplitParams
): Promise<TransactionInstruction> {
  const [lenderPool] = findLenderPoolPda(program.programId);
  const [merchantVault] = findMerchantVaultPda(
    params.merchantAuthority,
    program.programId
  );
  const escrowUsdcAta = getMerchantEscrowUsdcAta(
    params.usdcMint,
    merchantVault
  );
  const poolUsdcAta = getPoolUsdcAta(params.usdcMint, lenderPool);
  const merchantPollarUsdcAta =
    params.merchantPollarUsdcAta ??
    getWalletUsdcAta(params.usdcMint, params.merchantPollarWallet);

  return program.methods
    .settleSplit()
    .accountsStrict({
      cranker: params.cranker,
      lenderPool,
      merchantVault,
      escrowUsdcAta,
      poolUsdcAta,
      merchantPollarUsdcAta,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

export interface FundPoolParams {
  funder: PublicKey;
  usdcMint: PublicKey;
  /** Deposit amount in base units (6 decimals). */
  amount: BN;
  funderUsdcAta?: PublicKey;
}

export async function buildFundPoolIx(
  program: KiteVaultProgram,
  params: FundPoolParams
): Promise<TransactionInstruction> {
  const [lenderPool] = findLenderPoolPda(program.programId);
  const funderUsdcAta =
    params.funderUsdcAta ?? getWalletUsdcAta(params.usdcMint, params.funder);
  const poolUsdcAta = getPoolUsdcAta(params.usdcMint, lenderPool);

  return program.methods
    .fundPool(params.amount)
    .accountsStrict({
      funder: params.funder,
      lenderPool,
      funderUsdcAta,
      poolUsdcAta,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

export interface UpdateCreditLimitParams {
  admin: PublicKey;
  lenderPool: PublicKey;
  merchantVault: PublicKey;
  /** New credit limit in base units (6 decimals). */
  newCreditLimit: BN | bigint | number;
}

export async function buildUpdateCreditLimitIx(
  program: KiteVaultProgram,
  params: UpdateCreditLimitParams
): Promise<TransactionInstruction> {
  return program.methods
    .updateCreditLimit(new BN(params.newCreditLimit.toString()))
    .accountsStrict({
      admin: params.admin,
      lenderPool: params.lenderPool,
      merchantVault: params.merchantVault,
    })
    .instruction();
}

export interface RepayAdvanceParams {
  payer: PublicKey;
  merchantAuthority: PublicKey;
  usdcMint: PublicKey;
  /** Repayment amount in base units (6 decimals). On-chain caps at remaining_debt. */
  amount: BN;
  payerUsdcAta?: PublicKey;
}

export async function buildRepayAdvanceIx(
  program: KiteVaultProgram,
  params: RepayAdvanceParams
): Promise<TransactionInstruction> {
  const [lenderPool] = findLenderPoolPda(program.programId);
  const [merchantVault] = findMerchantVaultPda(
    params.merchantAuthority,
    program.programId
  );
  const payerUsdcAta =
    params.payerUsdcAta ?? getWalletUsdcAta(params.usdcMint, params.payer);
  const poolUsdcAta = getPoolUsdcAta(params.usdcMint, lenderPool);

  return program.methods
    .repayAdvance(params.amount)
    .accountsStrict({
      payer: params.payer,
      lenderPool,
      merchantVault,
      payerUsdcAta,
      poolUsdcAta,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}
