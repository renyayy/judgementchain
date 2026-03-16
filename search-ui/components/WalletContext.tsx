"use client";

import { BrowserProvider } from "ethers";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

type WalletContextValue = {
  address: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  provider: BrowserProvider | null;
  connecting: boolean;
  error: string | null;
};

const WalletContext = createContext<WalletContextValue | undefined>(undefined);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [provider, setProvider] = useState<BrowserProvider | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("ethereum" in window)) return;
    const eth = (window as any).ethereum;
    if (!eth) return;

    const p = new BrowserProvider(eth);
    setProvider(p);

    p.listAccounts()
      .then((accounts) => {
        if (accounts.length > 0) {
          setAddress(accounts[0].address);
        }
      })
      .catch(() => {
        // ignore
      });
  }, []);

  const connect = useCallback(async () => {
    if (!provider) {
      setError("MetaMask などのウォレットが検出できませんでした。");
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      const eth = (window as any).ethereum;
      await eth.request({ method: "eth_requestAccounts" });
      const accounts = await provider.listAccounts();
      if (accounts.length > 0) {
        setAddress(accounts[0].address);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "ウォレット接続に失敗しました。";
      setError(message);
    } finally {
      setConnecting(false);
    }
  }, [provider]);

  const disconnect = useCallback(() => {
    setAddress(null);
  }, []);

  return (
    <WalletContext.Provider
      value={{ address, connect, disconnect, provider, connecting, error }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWallet must be used within WalletProvider");
  }
  return ctx;
}

