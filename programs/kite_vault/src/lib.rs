use anchor_lang::prelude::*;
use anchor_spl::associated_token::{get_associated_token_address, AssociatedToken};
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

declare_id!("9ka46GuVNqdLggFQAYaCyRU4MiRBwmtRoUi6Kq7pDV4f");

pub const LENDER_POOL_SEED: &[u8] = b"lender_pool";
pub const MERCHANT_SEED: &[u8] = b"merchant";
pub const BPS_DENOMINATOR: u128 = 10_000;

pub fn compute_split(amount: u64, remaining_debt: u64, repayment_bps: u16) -> Result<(u64, u64)> {
    if remaining_debt == 0 {
        return Ok((0, amount));
    }

    let raw_lender_share_u128 = (amount as u128)
        .checked_mul(repayment_bps as u128)
        .ok_or(KiteError::MathOverflow)?
        .checked_div(BPS_DENOMINATOR)
        .ok_or(KiteError::MathOverflow)?;

    let raw_lender_share =
        u64::try_from(raw_lender_share_u128).map_err(|_| KiteError::MathOverflow)?;

    // Never overpay remaining_debt on the final checkout
    let lender_share = core::cmp::min(raw_lender_share, remaining_debt);
    let merchant_share = amount
        .checked_sub(lender_share)
        .ok_or(KiteError::MathOverflow)?;

    Ok((lender_share, merchant_share))
}

#[program]
pub mod kite_vault {
    use super::*;

    pub fn init_pool(ctx: Context<InitPool>, default_fee_bps: u16) -> Result<()> {
        require!(default_fee_bps <= 2000, KiteError::InvalidBps);

        let pool = &mut ctx.accounts.lender_pool;
        pool.admin = ctx.accounts.admin.key();
        pool.usdc_mint = ctx.accounts.usdc_mint.key();
        pool.total_deposited = 0;
        pool.total_disbursed = 0;
        pool.total_repaid = 0;
        pool.default_fee_bps = default_fee_bps;
        pool.bump = ctx.bumps.lender_pool;

        Ok(())
    }

    pub fn fund_pool(ctx: Context<FundPool>, amount: u64) -> Result<()> {
        require!(amount > 0, KiteError::InvalidAmount);

        let cpi_accounts = Transfer {
            from: ctx.accounts.funder_usdc_ata.to_account_info(),
            to: ctx.accounts.pool_usdc_ata.to_account_info(),
            authority: ctx.accounts.funder.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
        token::transfer(cpi_ctx, amount)?;

        let pool = &mut ctx.accounts.lender_pool;
        pool.total_deposited = pool
            .total_deposited
            .checked_add(amount)
            .ok_or(KiteError::MathOverflow)?;

        Ok(())
    }

    pub fn withdraw_pool(ctx: Context<WithdrawPool>, amount: u64) -> Result<()> {
        require!(amount > 0, KiteError::InvalidAmount);
        require!(
            ctx.accounts.pool_usdc_ata.amount >= amount,
            KiteError::InsufficientPoolLiquidity
        );

        let pool_bump = ctx.accounts.lender_pool.bump;
        let pool_seeds: &[&[&[u8]]] = &[&[LENDER_POOL_SEED, &[pool_bump]]];

        let cpi_accounts = Transfer {
            from: ctx.accounts.pool_usdc_ata.to_account_info(),
            to: ctx.accounts.admin_usdc_ata.to_account_info(),
            authority: ctx.accounts.lender_pool.to_account_info(),
        };
        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            cpi_accounts,
            pool_seeds,
        );
        token::transfer(cpi_ctx, amount)?;

        emit!(PoolWithdrawn {
            admin: ctx.accounts.admin.key(),
            amount,
        });

        Ok(())
    }

    pub fn register_merchant(
        ctx: Context<RegisterMerchant>,
        merchant_pollar_wallet: Pubkey,
        credit_limit: u64,
        repayment_bps: u16,
    ) -> Result<()> {
        require!((100..=5000).contains(&repayment_bps), KiteError::InvalidBps);
        // Ignore caller-supplied credit_limit to prevent self-granted arbitrary credit lines.
        // Credit limits start at $0 and are only granted by LenderPool.admin via `update_credit_limit`
        // after 3-Gate Verification + Firecrawl underwriting.
        let _ = credit_limit;

        let vault = &mut ctx.accounts.merchant_vault;
        vault.merchant_authority = ctx.accounts.merchant_authority.key();
        vault.merchant_pollar_wallet = merchant_pollar_wallet;
        vault.credit_limit = 0;
        vault.remaining_debt = 0;
        vault.total_volume = 0;
        vault.total_repaid = 0;
        vault.repayment_bps = repayment_bps;
        vault.is_active = true;
        vault.bump = ctx.bumps.merchant_vault;

        Ok(())
    }

    pub fn request_advance(ctx: Context<RequestAdvance>, amount: u64) -> Result<()> {
        let vault = &ctx.accounts.merchant_vault;
        require!(vault.is_active, KiteError::VaultInactive);
        require!(amount > 0, KiteError::InvalidAmount);
        require!(vault.remaining_debt == 0, KiteError::ActiveAdvanceExists);
        require!(amount <= vault.credit_limit, KiteError::ExceedsCreditLimit);
        require!(
            ctx.accounts.pool_usdc_ata.amount >= amount,
            KiteError::InsufficientPoolLiquidity
        );

        let fee_u128 = (amount as u128)
            .checked_mul(ctx.accounts.lender_pool.default_fee_bps as u128)
            .ok_or(KiteError::MathOverflow)?
            .checked_div(BPS_DENOMINATOR)
            .ok_or(KiteError::MathOverflow)?;
        let fee = u64::try_from(fee_u128).map_err(|_| KiteError::MathOverflow)?;
        let new_debt = amount.checked_add(fee).ok_or(KiteError::MathOverflow)?;

        let pool_bump = ctx.accounts.lender_pool.bump;
        let pool_seeds: &[&[&[u8]]] = &[&[LENDER_POOL_SEED, &[pool_bump]]];

        let cpi_accounts = Transfer {
            from: ctx.accounts.pool_usdc_ata.to_account_info(),
            to: ctx.accounts.merchant_pollar_usdc_ata.to_account_info(),
            authority: ctx.accounts.lender_pool.to_account_info(),
        };
        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            cpi_accounts,
            pool_seeds,
        );
        token::transfer(cpi_ctx, amount)?;

        let vault = &mut ctx.accounts.merchant_vault;
        vault.remaining_debt = new_debt;

        let pool = &mut ctx.accounts.lender_pool;
        pool.total_disbursed = pool
            .total_disbursed
            .checked_add(amount)
            .ok_or(KiteError::MathOverflow)?;

        emit!(AdvanceDisbursed {
            merchant: vault.key(),
            amount,
            fee,
            remaining_debt: new_debt,
        });

        Ok(())
    }

    pub fn pay_checkout(ctx: Context<PayCheckout>, amount: u64) -> Result<()> {
        require!(amount > 0, KiteError::InvalidAmount);
        require!(ctx.accounts.merchant_vault.is_active, KiteError::VaultInactive);

        let prev_debt = ctx.accounts.merchant_vault.remaining_debt;
        let repayment_bps = ctx.accounts.merchant_vault.repayment_bps;
        let (lender_share, merchant_share) = compute_split(amount, prev_debt, repayment_bps)?;

        if lender_share > 0 {
            let cpi_accounts = Transfer {
                from: ctx.accounts.payer_usdc_ata.to_account_info(),
                to: ctx.accounts.pool_usdc_ata.to_account_info(),
                authority: ctx.accounts.payer.to_account_info(),
            };
            let cpi_ctx =
                CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
            token::transfer(cpi_ctx, lender_share)?;
        }

        if merchant_share > 0 {
            let cpi_accounts = Transfer {
                from: ctx.accounts.payer_usdc_ata.to_account_info(),
                to: ctx.accounts.merchant_pollar_usdc_ata.to_account_info(),
                authority: ctx.accounts.payer.to_account_info(),
            };
            let cpi_ctx =
                CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
            token::transfer(cpi_ctx, merchant_share)?;
        }

        let vault = &mut ctx.accounts.merchant_vault;
        vault.remaining_debt = prev_debt
            .checked_sub(lender_share)
            .ok_or(KiteError::MathOverflow)?;
        vault.total_volume = vault
            .total_volume
            .checked_add(amount)
            .ok_or(KiteError::MathOverflow)?;
        vault.total_repaid = vault
            .total_repaid
            .checked_add(lender_share)
            .ok_or(KiteError::MathOverflow)?;

        let pool = &mut ctx.accounts.lender_pool;
        pool.total_repaid = pool
            .total_repaid
            .checked_add(lender_share)
            .ok_or(KiteError::MathOverflow)?;

        emit!(CheckoutPaid {
            merchant: vault.key(),
            payer: ctx.accounts.payer.key(),
            gross_amount: amount,
            lender_share,
            merchant_share,
            remaining_debt: vault.remaining_debt,
        });

        if prev_debt > 0 && vault.remaining_debt == 0 {
            emit!(DebtCleared {
                merchant: vault.key(),
                total_repaid: vault.total_repaid,
            });
        }

        Ok(())
    }

    pub fn settle_split(ctx: Context<SettleSplit>) -> Result<()> {
        require!(ctx.accounts.merchant_vault.is_active, KiteError::VaultInactive);

        let amount = ctx.accounts.escrow_usdc_ata.amount;
        require!(amount > 0, KiteError::NothingToSettle);

        let prev_debt = ctx.accounts.merchant_vault.remaining_debt;
        let repayment_bps = ctx.accounts.merchant_vault.repayment_bps;
        let (lender_share, merchant_share) = compute_split(amount, prev_debt, repayment_bps)?;

        let authority_key = ctx.accounts.merchant_vault.merchant_authority;
        let vault_bump = ctx.accounts.merchant_vault.bump;
        let vault_seeds: &[&[&[u8]]] = &[&[MERCHANT_SEED, authority_key.as_ref(), &[vault_bump]]];

        if lender_share > 0 {
            let cpi_accounts = Transfer {
                from: ctx.accounts.escrow_usdc_ata.to_account_info(),
                to: ctx.accounts.pool_usdc_ata.to_account_info(),
                authority: ctx.accounts.merchant_vault.to_account_info(),
            };
            let cpi_ctx = CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                cpi_accounts,
                vault_seeds,
            );
            token::transfer(cpi_ctx, lender_share)?;
        }

        if merchant_share > 0 {
            let cpi_accounts = Transfer {
                from: ctx.accounts.escrow_usdc_ata.to_account_info(),
                to: ctx.accounts.merchant_pollar_usdc_ata.to_account_info(),
                authority: ctx.accounts.merchant_vault.to_account_info(),
            };
            let cpi_ctx = CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                cpi_accounts,
                vault_seeds,
            );
            token::transfer(cpi_ctx, merchant_share)?;
        }

        let vault = &mut ctx.accounts.merchant_vault;
        vault.remaining_debt = prev_debt
            .checked_sub(lender_share)
            .ok_or(KiteError::MathOverflow)?;
        vault.total_volume = vault
            .total_volume
            .checked_add(amount)
            .ok_or(KiteError::MathOverflow)?;
        vault.total_repaid = vault
            .total_repaid
            .checked_add(lender_share)
            .ok_or(KiteError::MathOverflow)?;

        let pool = &mut ctx.accounts.lender_pool;
        pool.total_repaid = pool
            .total_repaid
            .checked_add(lender_share)
            .ok_or(KiteError::MathOverflow)?;

        emit!(CheckoutPaid {
            merchant: vault.key(),
            payer: ctx.accounts.cranker.key(),
            gross_amount: amount,
            lender_share,
            merchant_share,
            remaining_debt: vault.remaining_debt,
        });

        if prev_debt > 0 && vault.remaining_debt == 0 {
            emit!(DebtCleared {
                merchant: vault.key(),
                total_repaid: vault.total_repaid,
            });
        }

        Ok(())
    }

    pub fn update_credit_limit(
        ctx: Context<UpdateCreditLimit>,
        new_credit_limit: u64,
    ) -> Result<()> {
        ctx.accounts.merchant_vault.credit_limit = new_credit_limit;
        Ok(())
    }

    pub fn repay_advance(ctx: Context<RepayAdvance>, amount: u64) -> Result<()> {
        require!(amount > 0, KiteError::InvalidAmount);
        require!(ctx.accounts.merchant_vault.is_active, KiteError::VaultInactive);

        let prev_debt = ctx.accounts.merchant_vault.remaining_debt;
        require!(prev_debt > 0, KiteError::NoActiveDebt);

        let repay_amount = amount.min(prev_debt);

        let cpi_accounts = Transfer {
            from: ctx.accounts.payer_usdc_ata.to_account_info(),
            to: ctx.accounts.pool_usdc_ata.to_account_info(),
            authority: ctx.accounts.payer.to_account_info(),
        };
        let cpi_ctx = CpiContext::new(ctx.accounts.token_program.to_account_info(), cpi_accounts);
        token::transfer(cpi_ctx, repay_amount)?;

        let vault = &mut ctx.accounts.merchant_vault;
        vault.remaining_debt = prev_debt
            .checked_sub(repay_amount)
            .ok_or(KiteError::MathOverflow)?;
        vault.total_repaid = vault
            .total_repaid
            .checked_add(repay_amount)
            .ok_or(KiteError::MathOverflow)?;

        let pool = &mut ctx.accounts.lender_pool;
        pool.total_repaid = pool
            .total_repaid
            .checked_add(repay_amount)
            .ok_or(KiteError::MathOverflow)?;

        emit!(AdvanceRepaid {
            merchant: vault.key(),
            payer: ctx.accounts.payer.key(),
            amount: repay_amount,
            remaining_debt: vault.remaining_debt,
        });

        if vault.remaining_debt == 0 {
            emit!(DebtCleared {
                merchant: vault.key(),
                total_repaid: vault.total_repaid,
            });
        }

        Ok(())
    }
}

#[account]
pub struct LenderPool {
    pub admin: Pubkey,
    pub usdc_mint: Pubkey,
    pub total_deposited: u64,
    pub total_disbursed: u64,
    pub total_repaid: u64,
    pub default_fee_bps: u16,
    pub bump: u8,
}

#[account]
pub struct MerchantVault {
    pub merchant_authority: Pubkey,
    pub merchant_pollar_wallet: Pubkey,
    pub credit_limit: u64,
    pub remaining_debt: u64,
    pub total_volume: u64,
    pub total_repaid: u64,
    pub repayment_bps: u16,
    pub is_active: bool,
    pub bump: u8,
}

#[derive(Accounts)]
pub struct InitPool<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        init,
        payer = admin,
        space = 128,
        seeds = [LENDER_POOL_SEED],
        bump
    )]
    pub lender_pool: Account<'info, LenderPool>,
    pub usdc_mint: Account<'info, Mint>,
    #[account(
        init_if_needed,
        payer = admin,
        associated_token::mint = usdc_mint,
        associated_token::authority = lender_pool
    )]
    pub pool_usdc_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct FundPool<'info> {
    #[account(mut)]
    pub funder: Signer<'info>,
    #[account(
        mut,
        seeds = [LENDER_POOL_SEED],
        bump = lender_pool.bump
    )]
    pub lender_pool: Account<'info, LenderPool>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = funder
    )]
    pub funder_usdc_ata: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = lender_pool,
        constraint = pool_usdc_ata.key() == get_associated_token_address(&lender_pool.key(), &lender_pool.usdc_mint)
    )]
    pub pool_usdc_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct WithdrawPool<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        mut,
        seeds = [LENDER_POOL_SEED],
        bump = lender_pool.bump,
        has_one = admin
    )]
    pub lender_pool: Account<'info, LenderPool>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = lender_pool,
        constraint = pool_usdc_ata.key() == get_associated_token_address(&lender_pool.key(), &lender_pool.usdc_mint)
    )]
    pub pool_usdc_ata: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = admin
    )]
    pub admin_usdc_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct RegisterMerchant<'info> {
    #[account(mut)]
    pub merchant_authority: Signer<'info>,
    #[account(
        seeds = [LENDER_POOL_SEED],
        bump = lender_pool.bump
    )]
    pub lender_pool: Account<'info, LenderPool>,
    #[account(
        init,
        payer = merchant_authority,
        space = 144,
        seeds = [MERCHANT_SEED, merchant_authority.key().as_ref()],
        bump
    )]
    pub merchant_vault: Account<'info, MerchantVault>,
    #[account(address = lender_pool.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,
    #[account(
        init_if_needed,
        payer = merchant_authority,
        associated_token::mint = usdc_mint,
        associated_token::authority = merchant_vault
    )]
    pub escrow_usdc_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RequestAdvance<'info> {
    #[account(mut)]
    pub merchant_authority: Signer<'info>,
    #[account(
        mut,
        seeds = [LENDER_POOL_SEED],
        bump = lender_pool.bump
    )]
    pub lender_pool: Account<'info, LenderPool>,
    #[account(
        mut,
        seeds = [MERCHANT_SEED, merchant_vault.merchant_authority.as_ref()],
        bump = merchant_vault.bump,
        has_one = merchant_authority
    )]
    pub merchant_vault: Account<'info, MerchantVault>,
    #[account(address = lender_pool.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,
    /// CHECK: Verified via address constraint against merchant_vault.merchant_pollar_wallet
    #[account(address = merchant_vault.merchant_pollar_wallet)]
    pub merchant_pollar_wallet: UncheckedAccount<'info>,
    #[account(
        mut,
        associated_token::mint = usdc_mint,
        associated_token::authority = lender_pool
    )]
    pub pool_usdc_ata: Account<'info, TokenAccount>,
    #[account(
        init_if_needed,
        payer = merchant_authority,
        associated_token::mint = usdc_mint,
        associated_token::authority = merchant_pollar_wallet
    )]
    pub merchant_pollar_usdc_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PayCheckout<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        mut,
        seeds = [LENDER_POOL_SEED],
        bump = lender_pool.bump
    )]
    pub lender_pool: Account<'info, LenderPool>,
    #[account(
        mut,
        seeds = [MERCHANT_SEED, merchant_vault.merchant_authority.as_ref()],
        bump = merchant_vault.bump
    )]
    pub merchant_vault: Account<'info, MerchantVault>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = payer
    )]
    pub payer_usdc_ata: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = lender_pool,
        constraint = pool_usdc_ata.key() == get_associated_token_address(&lender_pool.key(), &lender_pool.usdc_mint)
    )]
    pub pool_usdc_ata: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = merchant_vault.merchant_pollar_wallet
    )]
    pub merchant_pollar_usdc_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct SettleSplit<'info> {
    pub cranker: Signer<'info>,
    #[account(
        mut,
        seeds = [LENDER_POOL_SEED],
        bump = lender_pool.bump
    )]
    pub lender_pool: Account<'info, LenderPool>,
    #[account(
        mut,
        seeds = [MERCHANT_SEED, merchant_vault.merchant_authority.as_ref()],
        bump = merchant_vault.bump
    )]
    pub merchant_vault: Account<'info, MerchantVault>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = merchant_vault,
        constraint = escrow_usdc_ata.key() == get_associated_token_address(&merchant_vault.key(), &lender_pool.usdc_mint)
    )]
    pub escrow_usdc_ata: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = lender_pool,
        constraint = pool_usdc_ata.key() == get_associated_token_address(&lender_pool.key(), &lender_pool.usdc_mint)
    )]
    pub pool_usdc_ata: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = merchant_vault.merchant_pollar_wallet
    )]
    pub merchant_pollar_usdc_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct UpdateCreditLimit<'info> {
    pub admin: Signer<'info>,
    #[account(
        seeds = [LENDER_POOL_SEED],
        bump = lender_pool.bump,
        has_one = admin
    )]
    pub lender_pool: Account<'info, LenderPool>,
    #[account(
        mut,
        seeds = [MERCHANT_SEED, merchant_vault.merchant_authority.as_ref()],
        bump = merchant_vault.bump
    )]
    pub merchant_vault: Account<'info, MerchantVault>,
}

#[derive(Accounts)]
pub struct RepayAdvance<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        mut,
        seeds = [LENDER_POOL_SEED],
        bump = lender_pool.bump
    )]
    pub lender_pool: Account<'info, LenderPool>,
    #[account(
        mut,
        seeds = [MERCHANT_SEED, merchant_vault.merchant_authority.as_ref()],
        bump = merchant_vault.bump
    )]
    pub merchant_vault: Account<'info, MerchantVault>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = payer
    )]
    pub payer_usdc_ata: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::mint = lender_pool.usdc_mint,
        token::authority = lender_pool,
        constraint = pool_usdc_ata.key() == get_associated_token_address(&lender_pool.key(), &lender_pool.usdc_mint)
    )]
    pub pool_usdc_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[event]
pub struct PoolWithdrawn {
    pub admin: Pubkey,
    pub amount: u64,
}

#[event]
pub struct AdvanceDisbursed {
    pub merchant: Pubkey,
    pub amount: u64,
    pub fee: u64,
    pub remaining_debt: u64,
}

#[event]
pub struct AdvanceRepaid {
    pub merchant: Pubkey,
    pub payer: Pubkey,
    pub amount: u64,
    pub remaining_debt: u64,
}

#[event]
pub struct CheckoutPaid {
    pub merchant: Pubkey,
    pub payer: Pubkey,
    pub gross_amount: u64,
    pub lender_share: u64,
    pub merchant_share: u64,
    pub remaining_debt: u64,
}

#[event]
pub struct DebtCleared {
    pub merchant: Pubkey,
    pub total_repaid: u64,
}

#[error_code]
pub enum KiteError {
    #[msg("Amount must be greater than zero")]
    InvalidAmount,
    #[msg("Basis points value is out of allowed range")]
    InvalidBps,
    #[msg("Merchant vault is inactive")]
    VaultInactive,
    #[msg("An active advance already exists for this merchant")]
    ActiveAdvanceExists,
    #[msg("Requested advance exceeds merchant credit limit")]
    ExceedsCreditLimit,
    #[msg("Lender pool has insufficient USDC liquidity")]
    InsufficientPoolLiquidity,
    #[msg("Escrow account has no USDC balance to settle")]
    NothingToSettle,
    #[msg("Arithmetic overflow or underflow")]
    MathOverflow,
    #[msg("Merchant vault has no active debt to repay")]
    NoActiveDebt,
}
