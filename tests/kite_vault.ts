import * as anchor from "@coral-xyz/anchor";
import { Program, BN, EventParser } from "@coral-xyz/anchor";
import {
  Keypair,
  PublicKey,
  SystemProgram,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createMint,
  getOrCreateAssociatedTokenAccount,
  getAssociatedTokenAddressSync,
  mintTo,
  transfer,
  getAccount,
} from "@solana/spl-token";
import { assert, expect } from "chai";
import { KiteVault } from "../target/types/kite_vault";

const USDC_DECIMALS = 6;
const USDC = (n: number) => new BN(Math.round(n * 10 ** USDC_DECIMALS));

describe("kite_vault", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.KiteVault as Program<KiteVault>;
  const connection = provider.connection;
  const admin = (provider.wallet as anchor.Wallet).payer;

  let usdcMint: PublicKey;
  let lenderPoolPda: PublicKey;
  let poolUsdcAta: PublicKey;
  let adminUsdcAta: PublicKey;

  const merchantAuthority = Keypair.generate();
  const merchantPollarWallet = Keypair.generate();
  const customer = Keypair.generate();
  const cranker = Keypair.generate();
  const attacker = Keypair.generate();

  let merchantVaultPda: PublicKey;
  let escrowUsdcAta: PublicKey;
  let merchantPollarUsdcAta: PublicKey;
  let customerUsdcAta: PublicKey;

  async function airdrop(pubkey: PublicKey, sol = 5) {
    const sig = await connection.requestAirdrop(pubkey, sol * LAMPORTS_PER_SOL);
    const latestBlockhash = await connection.getLatestBlockhash();
    await connection.confirmTransaction(
      { signature: sig, ...latestBlockhash },
      "confirmed"
    );
  }

  async function parseEvents(txSig: string) {
    const latestBlockhash = await connection.getLatestBlockhash();
    await connection.confirmTransaction(
      { signature: txSig, ...latestBlockhash },
      "confirmed"
    );
    const tx = await connection.getTransaction(txSig, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
    const logs = tx?.meta?.logMessages ?? [];
    const parser = new EventParser(program.programId, program.coder);
    const events: Array<{ name: string; data: any }> = [];
    for (const event of parser.parseLogs(logs)) {
      events.push(event);
    }
    return events;
  }

  before(async () => {
    await Promise.all([
      airdrop(merchantAuthority.publicKey, 5),
      airdrop(customer.publicKey, 5),
      airdrop(cranker.publicKey, 2),
      airdrop(attacker.publicKey, 2),
    ]);

    usdcMint = await createMint(
      connection,
      admin,
      admin.publicKey,
      null,
      USDC_DECIMALS
    );

    [lenderPoolPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("lender_pool")],
      program.programId
    );
    poolUsdcAta = getAssociatedTokenAddressSync(usdcMint, lenderPoolPda, true);

    [merchantVaultPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("merchant"), merchantAuthority.publicKey.toBuffer()],
      program.programId
    );
    escrowUsdcAta = getAssociatedTokenAddressSync(
      usdcMint,
      merchantVaultPda,
      true
    );
    merchantPollarUsdcAta = getAssociatedTokenAddressSync(
      usdcMint,
      merchantPollarWallet.publicKey,
      false
    );

    const adminAtaAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      admin,
      usdcMint,
      admin.publicKey
    );
    adminUsdcAta = adminAtaAccount.address;

    const customerAtaAccount = await getOrCreateAssociatedTokenAccount(
      connection,
      admin,
      usdcMint,
      customer.publicKey
    );
    customerUsdcAta = customerAtaAccount.address;

    // Mint 20,000 USDC to admin/funder and 10,000 USDC to customer
    await mintTo(
      connection,
      admin,
      usdcMint,
      adminUsdcAta,
      admin,
      BigInt(USDC(20_000).toString())
    );
    await mintTo(
      connection,
      admin,
      usdcMint,
      customerUsdcAta,
      admin,
      BigInt(USDC(10_000).toString())
    );
  });

  it("1) init_pool & fund_pool (10,000 USDC)", async () => {
    const defaultFeeBps = 500; // 5.00%

    await program.methods
      .initPool(defaultFeeBps)
      .accountsStrict({
        admin: admin.publicKey,
        lenderPool: lenderPoolPda,
        usdcMint,
        poolUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    await program.methods
      .fundPool(USDC(10_000))
      .accountsStrict({
        funder: admin.publicKey,
        lenderPool: lenderPoolPda,
        funderUsdcAta: adminUsdcAta,
        poolUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();

    const poolAccount = await program.account.lenderPool.fetch(lenderPoolPda);
    const poolTokenAccount = await getAccount(connection, poolUsdcAta);

    assert.equal(poolAccount.admin.toBase58(), admin.publicKey.toBase58());
    assert.equal(poolAccount.usdcMint.toBase58(), usdcMint.toBase58());
    assert.equal(poolAccount.defaultFeeBps, 500);
    assert.equal(poolAccount.totalDeposited.toString(), "10000000000");
    assert.equal(poolTokenAccount.amount.toString(), "10000000000");
  });

  it("2) register_merchant & request_advance (500 USDC limit, 2000 bps -> 500 USDC received, 525 USDC debt)", async () => {
    await program.methods
      .registerMerchant(merchantPollarWallet.publicKey, USDC(500), 2000)
      .accountsStrict({
        merchantAuthority: merchantAuthority.publicKey,
        lenderPool: lenderPoolPda,
        merchantVault: merchantVaultPda,
        usdcMint,
        escrowUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([merchantAuthority])
      .rpc();

    const txSig = await program.methods
      .requestAdvance(USDC(500))
      .accountsStrict({
        merchantAuthority: merchantAuthority.publicKey,
        lenderPool: lenderPoolPda,
        merchantVault: merchantVaultPda,
        usdcMint,
        merchantPollarWallet: merchantPollarWallet.publicKey,
        poolUsdcAta,
        merchantPollarUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([merchantAuthority])
      .rpc();

    const events = await parseEvents(txSig);
    const disbursed = events.find((e) => e.name === "advanceDisbursed");
    assert.isDefined(disbursed, "AdvanceDisbursed event should be emitted");
    assert.equal(disbursed.data.amount.toString(), "500000000");
    assert.equal(disbursed.data.fee.toString(), "25000000");
    assert.equal(disbursed.data.remainingDebt.toString(), "525000000");

    const vault = await program.account.merchantVault.fetch(merchantVaultPda);
    const pool = await program.account.lenderPool.fetch(lenderPoolPda);
    const merchantTokenAccount = await getAccount(
      connection,
      merchantPollarUsdcAta
    );
    const poolTokenAccount = await getAccount(connection, poolUsdcAta);

    assert.equal(merchantTokenAccount.amount.toString(), "500000000");
    assert.equal(poolTokenAccount.amount.toString(), "9500000000");
    assert.equal(vault.remainingDebt.toString(), "525000000");
    assert.equal(vault.repaymentBps, 2000);
    assert.equal(vault.isActive, true);
    assert.equal(pool.totalDisbursed.toString(), "500000000");
  });

  it("3) pay_checkout Path A (100 USDC -> +20 pool, +80 merchant, 505 USDC debt)", async () => {
    const poolBefore = (await getAccount(connection, poolUsdcAta)).amount;
    const merchantBefore = (
      await getAccount(connection, merchantPollarUsdcAta)
    ).amount;

    const txSig = await program.methods
      .payCheckout(USDC(100))
      .accountsStrict({
        payer: customer.publicKey,
        lenderPool: lenderPoolPda,
        merchantVault: merchantVaultPda,
        payerUsdcAta: customerUsdcAta,
        poolUsdcAta,
        merchantPollarUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([customer])
      .rpc();

    const events = await parseEvents(txSig);
    const paid = events.find((e) => e.name === "checkoutPaid");
    assert.isDefined(paid, "CheckoutPaid event should be emitted");
    assert.equal(paid.data.lenderShare.toString(), "20000000");
    assert.equal(paid.data.merchantShare.toString(), "80000000");
    assert.equal(paid.data.remainingDebt.toString(), "505000000");

    const poolAfter = (await getAccount(connection, poolUsdcAta)).amount;
    const merchantAfter = (
      await getAccount(connection, merchantPollarUsdcAta)
    ).amount;
    const vault = await program.account.merchantVault.fetch(merchantVaultPda);
    const pool = await program.account.lenderPool.fetch(lenderPoolPda);

    assert.equal((poolAfter - poolBefore).toString(), "20000000");
    assert.equal((merchantAfter - merchantBefore).toString(), "80000000");
    assert.equal(vault.remainingDebt.toString(), "505000000");
    assert.equal(vault.totalVolume.toString(), "100000000");
    assert.equal(vault.totalRepaid.toString(), "20000000");
    assert.equal(pool.totalRepaid.toString(), "20000000");
  });

  it("4) settle_split Path B (100 USDC to escrow_usdc_ata -> settle_split -> +20 pool, +80 merchant, 0 escrow, 485 USDC debt)", async () => {
    // Customer sends 100 USDC directly into merchant vault's escrow_usdc_ata
    await transfer(
      connection,
      customer,
      customerUsdcAta,
      escrowUsdcAta,
      customer,
      BigInt(USDC(100).toString())
    );

    const escrowBefore = (await getAccount(connection, escrowUsdcAta)).amount;
    assert.equal(escrowBefore.toString(), "100000000");

    const poolBefore = (await getAccount(connection, poolUsdcAta)).amount;
    const merchantBefore = (
      await getAccount(connection, merchantPollarUsdcAta)
    ).amount;

    // Permissionless cranker settles the escrow split
    const txSig = await program.methods
      .settleSplit()
      .accountsStrict({
        cranker: cranker.publicKey,
        lenderPool: lenderPoolPda,
        merchantVault: merchantVaultPda,
        escrowUsdcAta,
        poolUsdcAta,
        merchantPollarUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([cranker])
      .rpc();

    const events = await parseEvents(txSig);
    const paid = events.find((e) => e.name === "checkoutPaid");
    assert.isDefined(paid, "CheckoutPaid event should be emitted");
    assert.equal(paid.data.lenderShare.toString(), "20000000");
    assert.equal(paid.data.merchantShare.toString(), "80000000");
    assert.equal(paid.data.remainingDebt.toString(), "485000000");

    const poolAfter = (await getAccount(connection, poolUsdcAta)).amount;
    const merchantAfter = (
      await getAccount(connection, merchantPollarUsdcAta)
    ).amount;
    const escrowAfter = (await getAccount(connection, escrowUsdcAta)).amount;
    const vault = await program.account.merchantVault.fetch(merchantVaultPda);

    assert.equal((poolAfter - poolBefore).toString(), "20000000");
    assert.equal((merchantAfter - merchantBefore).toString(), "80000000");
    assert.equal(escrowAfter.toString(), "0");
    assert.equal(vault.remainingDebt.toString(), "485000000");
  });

  it("5) Final payoff cap (pay 100 USDC when debt is 10 USDC -> +10 pool, +90 merchant, 0 debt, DebtCleared emitted)", async () => {
    // Reduce remaining debt from 485 USDC to 10 USDC:
    // 2,375 USDC checkout at 20% = 475 USDC repaid -> remaining_debt = 10 USDC
    await program.methods
      .payCheckout(USDC(2375))
      .accountsStrict({
        payer: customer.publicKey,
        lenderPool: lenderPoolPda,
        merchantVault: merchantVaultPda,
        payerUsdcAta: customerUsdcAta,
        poolUsdcAta,
        merchantPollarUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([customer])
      .rpc();

    const vaultMid = await program.account.merchantVault.fetch(
      merchantVaultPda
    );
    assert.equal(vaultMid.remainingDebt.toString(), "10000000");

    const poolBefore = (await getAccount(connection, poolUsdcAta)).amount;
    const merchantBefore = (
      await getAccount(connection, merchantPollarUsdcAta)
    ).amount;

    // Now pay 100 USDC: raw 20% = 20 USDC, must be capped at 10 USDC remaining debt
    const txSig = await program.methods
      .payCheckout(USDC(100))
      .accountsStrict({
        payer: customer.publicKey,
        lenderPool: lenderPoolPda,
        merchantVault: merchantVaultPda,
        payerUsdcAta: customerUsdcAta,
        poolUsdcAta,
        merchantPollarUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([customer])
      .rpc();

    const events = await parseEvents(txSig);
    const cleared = events.find((e) => e.name === "debtCleared");
    assert.isDefined(cleared, "DebtCleared event should be emitted");
    assert.equal(cleared.data.totalRepaid.toString(), "525000000");

    const poolAfter = (await getAccount(connection, poolUsdcAta)).amount;
    const merchantAfter = (
      await getAccount(connection, merchantPollarUsdcAta)
    ).amount;
    const vaultAfter = await program.account.merchantVault.fetch(
      merchantVaultPda
    );

    assert.equal((poolAfter - poolBefore).toString(), "10000000");
    assert.equal((merchantAfter - merchantBefore).toString(), "90000000");
    assert.equal(vaultAfter.remainingDebt.toString(), "0");
    assert.equal(vaultAfter.totalRepaid.toString(), "525000000");
  });

  it("6) Post-payoff 100% pass-through (pay 100 USDC when debt == 0 -> 0 pool, +100 merchant)", async () => {
    const poolBefore = (await getAccount(connection, poolUsdcAta)).amount;
    const merchantBefore = (
      await getAccount(connection, merchantPollarUsdcAta)
    ).amount;

    const txSig = await program.methods
      .payCheckout(USDC(100))
      .accountsStrict({
        payer: customer.publicKey,
        lenderPool: lenderPoolPda,
        merchantVault: merchantVaultPda,
        payerUsdcAta: customerUsdcAta,
        poolUsdcAta,
        merchantPollarUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([customer])
      .rpc();

    const events = await parseEvents(txSig);
    const paid = events.find((e) => e.name === "checkoutPaid");
    assert.isDefined(paid, "CheckoutPaid event should be emitted");
    assert.equal(paid.data.lenderShare.toString(), "0");
    assert.equal(paid.data.merchantShare.toString(), "100000000");
    assert.equal(paid.data.remainingDebt.toString(), "0");
    assert.isUndefined(
      events.find((e) => e.name === "debtCleared"),
      "DebtCleared should not re-emit when debt was already 0"
    );

    const poolAfter = (await getAccount(connection, poolUsdcAta)).amount;
    const merchantAfter = (
      await getAccount(connection, merchantPollarUsdcAta)
    ).amount;

    assert.equal((poolAfter - poolBefore).toString(), "0");
    assert.equal((merchantAfter - merchantBefore).toString(), "100000000");
  });

  it("7) Negative/security cases & admin update_credit_limit", async () => {
    // 7a. Rejects advance > credit_limit (500 USDC limit, ask for 600 USDC)
    let failed = false;
    try {
      await program.methods
        .requestAdvance(USDC(600))
        .accountsStrict({
          merchantAuthority: merchantAuthority.publicKey,
          lenderPool: lenderPoolPda,
          merchantVault: merchantVaultPda,
          usdcMint,
          merchantPollarWallet: merchantPollarWallet.publicKey,
          poolUsdcAta,
          merchantPollarUsdcAta,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([merchantAuthority])
        .rpc();
    } catch (err: any) {
      failed = true;
      expect(err.toString()).to.include("ExceedsCreditLimit");
    }
    assert.isTrue(failed, "Advance above credit limit must fail");

    // Take a valid 100 USDC advance so remaining_debt > 0
    await program.methods
      .requestAdvance(USDC(100))
      .accountsStrict({
        merchantAuthority: merchantAuthority.publicKey,
        lenderPool: lenderPoolPda,
        merchantVault: merchantVaultPda,
        usdcMint,
        merchantPollarWallet: merchantPollarWallet.publicKey,
        poolUsdcAta,
        merchantPollarUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([merchantAuthority])
      .rpc();

    // 7b. Rejects second advance while remaining_debt > 0
    failed = false;
    try {
      await program.methods
        .requestAdvance(USDC(50))
        .accountsStrict({
          merchantAuthority: merchantAuthority.publicKey,
          lenderPool: lenderPoolPda,
          merchantVault: merchantVaultPda,
          usdcMint,
          merchantPollarWallet: merchantPollarWallet.publicKey,
          poolUsdcAta,
          merchantPollarUsdcAta,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([merchantAuthority])
        .rpc();
    } catch (err: any) {
      failed = true;
      expect(err.toString()).to.include("ActiveAdvanceExists");
    }
    assert.isTrue(failed, "Second advance with active debt must fail");

    // 7c. Rejects request_advance from non-authority
    failed = false;
    try {
      await program.methods
        .requestAdvance(USDC(50))
        .accountsStrict({
          merchantAuthority: attacker.publicKey,
          lenderPool: lenderPoolPda,
          merchantVault: merchantVaultPda,
          usdcMint,
          merchantPollarWallet: merchantPollarWallet.publicKey,
          poolUsdcAta,
          merchantPollarUsdcAta,
          tokenProgram: TOKEN_PROGRAM_ID,
          associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .signers([attacker])
        .rpc();
    } catch (err: any) {
      failed = true;
      expect(err.toString()).to.include("ConstraintHasOne");
    }
    assert.isTrue(failed, "Non-authority request_advance must fail");

    // 7d. Rejects settle_split on empty escrow
    failed = false;
    try {
      await program.methods
        .settleSplit()
        .accountsStrict({
          cranker: cranker.publicKey,
          lenderPool: lenderPoolPda,
          merchantVault: merchantVaultPda,
          escrowUsdcAta,
          poolUsdcAta,
          merchantPollarUsdcAta,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([cranker])
        .rpc();
    } catch (err: any) {
      failed = true;
      expect(err.toString()).to.include("NothingToSettle");
    }
    assert.isTrue(failed, "settle_split on empty escrow must fail");

    // 7e. Admin can update_credit_limit; non-admin cannot
    await program.methods
      .updateCreditLimit(USDC(1_000))
      .accountsStrict({
        admin: admin.publicKey,
        lenderPool: lenderPoolPda,
        merchantVault: merchantVaultPda,
      })
      .rpc();

    const updatedVault = await program.account.merchantVault.fetch(
      merchantVaultPda
    );
    assert.equal(updatedVault.creditLimit.toString(), "1000000000");

    failed = false;
    try {
      await program.methods
        .updateCreditLimit(USDC(5_000))
        .accountsStrict({
          admin: attacker.publicKey,
          lenderPool: lenderPoolPda,
          merchantVault: merchantVaultPda,
        })
        .signers([attacker])
        .rpc();
    } catch (err: any) {
      failed = true;
      expect(err.toString()).to.include("ConstraintHasOne");
    }
    assert.isTrue(failed, "Non-admin update_credit_limit must fail");
  });

  it("8) repay_advance (partial repay, overpay cap & DebtCleared, rejects NoActiveDebt & InvalidAmount)", async () => {
    // From test 7, merchant has 100 USDC advance -> 105 USDC remaining_debt
    const vaultStart = await program.account.merchantVault.fetch(
      merchantVaultPda
    );
    assert.equal(vaultStart.remainingDebt.toString(), "105000000");

    // 8a. Reject amount == 0
    let failed = false;
    try {
      await program.methods
        .repayAdvance(new BN(0))
        .accountsStrict({
          payer: customer.publicKey,
          lenderPool: lenderPoolPda,
          merchantVault: merchantVaultPda,
          payerUsdcAta: customerUsdcAta,
          poolUsdcAta,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([customer])
        .rpc();
    } catch (err: any) {
      failed = true;
      expect(err.toString()).to.include("InvalidAmount");
    }
    assert.isTrue(failed, "repay_advance with 0 amount must fail");

    // 8b. Partial repay of 40 USDC -> 65 USDC remaining
    const poolBeforePartial = (await getAccount(connection, poolUsdcAta)).amount;
    const txPartial = await program.methods
      .repayAdvance(USDC(40))
      .accountsStrict({
        payer: customer.publicKey,
        lenderPool: lenderPoolPda,
        merchantVault: merchantVaultPda,
        payerUsdcAta: customerUsdcAta,
        poolUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([customer])
      .rpc();

    const eventsPartial = await parseEvents(txPartial);
    const repaidPartial = eventsPartial.find((e) => e.name === "advanceRepaid");
    assert.isDefined(repaidPartial, "AdvanceRepaid event should be emitted");
    assert.equal(repaidPartial.data.amount.toString(), "40000000");
    assert.equal(repaidPartial.data.remainingDebt.toString(), "65000000");
    assert.isUndefined(
      eventsPartial.find((e) => e.name === "debtCleared"),
      "DebtCleared must not emit on partial repayment"
    );

    const poolAfterPartial = (await getAccount(connection, poolUsdcAta)).amount;
    assert.equal((poolAfterPartial - poolBeforePartial).toString(), "40000000");

    // 8c. Overpay attempt of 200 USDC when only 65 USDC owed -> capped at 65 USDC, DebtCleared emitted
    const payerBeforeClear = (await getAccount(connection, customerUsdcAta)).amount;
    const poolBeforeClear = (await getAccount(connection, poolUsdcAta)).amount;

    const txClear = await program.methods
      .repayAdvance(USDC(200))
      .accountsStrict({
        payer: customer.publicKey,
        lenderPool: lenderPoolPda,
        merchantVault: merchantVaultPda,
        payerUsdcAta: customerUsdcAta,
        poolUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .signers([customer])
      .rpc();

    const eventsClear = await parseEvents(txClear);
    const repaidClear = eventsClear.find((e) => e.name === "advanceRepaid");
    const debtCleared = eventsClear.find((e) => e.name === "debtCleared");
    assert.isDefined(repaidClear, "AdvanceRepaid event should be emitted");
    assert.equal(repaidClear.data.amount.toString(), "65000000");
    assert.equal(repaidClear.data.remainingDebt.toString(), "0");
    assert.isDefined(debtCleared, "DebtCleared event should be emitted");

    const payerAfterClear = (await getAccount(connection, customerUsdcAta)).amount;
    const poolAfterClear = (await getAccount(connection, poolUsdcAta)).amount;
    const vaultCleared = await program.account.merchantVault.fetch(
      merchantVaultPda
    );

    assert.equal((payerBeforeClear - payerAfterClear).toString(), "65000000");
    assert.equal((poolAfterClear - poolBeforeClear).toString(), "65000000");
    assert.equal(vaultCleared.remainingDebt.toString(), "0");

    // 8d. Reject repay_advance when remaining_debt == 0
    failed = false;
    try {
      await program.methods
        .repayAdvance(USDC(10))
        .accountsStrict({
          payer: customer.publicKey,
          lenderPool: lenderPoolPda,
          merchantVault: merchantVaultPda,
          payerUsdcAta: customerUsdcAta,
          poolUsdcAta,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([customer])
        .rpc();
    } catch (err: any) {
      failed = true;
      expect(err.toString()).to.include("NoActiveDebt");
    }
    assert.isTrue(failed, "repay_advance with zero debt must fail");
  });
});
