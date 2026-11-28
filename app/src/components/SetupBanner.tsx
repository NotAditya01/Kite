"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert02Icon,
  Cancel01Icon,
  InformationCircleIcon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import type { EnvDiagnostics } from "@/lib/format";

export interface SetupBannerProps {
  diagnostics: EnvDiagnostics;
  poolMintFallback: string | null;
  pollarConfigStatus: "loading" | "ready" | "error";
  onRetryPollar: () => void;
}

export function SetupBanner({
  diagnostics,
  poolMintFallback,
  pollarConfigStatus,
  onRetryPollar,
}: SetupBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  const effectiveMissing = diagnostics.missingVars.filter((item) => {
    if (item.key === "NEXT_PUBLIC_KUSDC_MINT" && poolMintFallback) {
      return false;
    }
    return true;
  });

  const showPollarError =
    diagnostics.hasPollarKey && pollarConfigStatus === "error";

  if (dismissed || (effectiveMissing.length === 0 && !showPollarError)) {
    return null;
  }

  return (
    <div
      role="status"
      className="mb-6 rounded-xl border border-[#E6D5A9] bg-[#FFFBEB] px-4 py-3.5 text-[14px] text-[#18181B]"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E6D5A9] bg-white text-[#92400E]">
            <HugeiconsIcon icon={Alert02Icon} size={15} strokeWidth={1.8} />
          </span>
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-[#18181B]">
                Devnet environment notice
              </span>
              <span className="rounded border border-[#E6D5A9] bg-white px-1.5 py-0.5 font-mono text-[12px] text-[#92400E]">
                app/.env.local
              </span>
            </div>

            {effectiveMissing.length > 0 && (
              <ul className="space-y-1.5 text-[13px] text-[#52525B]">
                {effectiveMissing.map((item) => (
                  <li key={item.key} className="flex items-start gap-2">
                    <HugeiconsIcon
                      icon={InformationCircleIcon}
                      size={14}
                      strokeWidth={1.8}
                      className="mt-0.5 shrink-0 text-[#92400E]"
                    />
                    <span className="min-w-0 break-words">
                      <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[12px] text-[#18181B]">
                        {item.key}
                      </code>{" "}
                      — {item.impact}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {showPollarError && (
              <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-[#52525B]">
                <span>
                  Pollar SDK could not load project config. Check{" "}
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[12px] text-[#18181B]">
                    NEXT_PUBLIC_POLLAR_PROJECT_ID
                  </code>{" "}
                  and retry.
                </span>
                <button
                  type="button"
                  onClick={onRetryPollar}
                  className="kite-btn inline-flex items-center gap-1.5 rounded-full border border-[#D4D4D8] bg-white px-3 py-1 text-[12px] font-medium text-[#18181B] hover:border-[#18181B]"
                >
                  <HugeiconsIcon
                    icon={RefreshIcon}
                    size={13}
                    strokeWidth={1.8}
                  />
                  Retry Pollar Config
                </button>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss setup banner"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#52525B] transition hover:bg-white hover:text-[#18181B]"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={16} strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
