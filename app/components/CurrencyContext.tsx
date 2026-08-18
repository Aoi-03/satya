"use client";

import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";

/**
 * CurrencyContext — provides live Ryo/Kitsu balances to the TopBar.
 *
 * The new GIS backend has no economy system, so getDashboard() doesn't
 * exist. We keep the context shape identical so no consumer components
 * need to change — balances just stay null and the TopBar renders
 * nothing for them.
 */

interface CurrencyState {
  ryo: number | null;
  kitsu: number | null;
  /** No-op in the new backend — kept for API compatibility */
  refresh: () => void;
}

const CurrencyContext = createContext<CurrencyState>({
  ryo: null,
  kitsu: null,
  refresh: () => {},
});

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [ryo]   = useState<number | null>(null);
  const [kitsu] = useState<number | null>(null);

  return (
    <CurrencyContext.Provider value={{ ryo, kitsu, refresh: () => {} }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
