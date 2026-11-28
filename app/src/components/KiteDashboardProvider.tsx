"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  useKiteDashboard,
  type KiteDashboardState,
} from "@/hooks/useKiteDashboard";

const KiteDashboardContext = createContext<KiteDashboardState | null>(null);

export function KiteDashboardProvider({ children }: { children: ReactNode }) {
  const dashboard = useKiteDashboard();

  return (
    <KiteDashboardContext.Provider value={dashboard}>
      {children}
    </KiteDashboardContext.Provider>
  );
}

export function useKiteDashboardContext(): KiteDashboardState {
  const context = useContext(KiteDashboardContext);
  if (!context) {
    throw new Error(
      "useKiteDashboardContext must be used within a KiteDashboardProvider"
    );
  }
  return context;
}
