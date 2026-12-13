'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  checkFreighterInstalled,
  connectFreighter,
  disconnectFreighter,
  signXdr,
} from './freighter';

interface WalletContextValue {
  connected: boolean;
  publicKey: string | null;
  connecting: boolean;
  error: string | null;
  freighterInstalled: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  signTransaction: (xdr: string, networkPassphrase: string) => Promise<string>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

const STORAGE_KEY = 'puente_wallet_pk';

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [connected, setConnected] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freighterInstalled, setFreighterInstalled] = useState(false);

  useEffect(() => {
    checkFreighterInstalled().then(setFreighterInstalled);
    const saved = sessionStorage.getItem(STORAGE_KEY);
    if (saved) {
      setPublicKey(saved);
      setConnected(true);
    }
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      const pk = await connectFreighter();
      setPublicKey(pk);
      setConnected(true);
      sessionStorage.setItem(STORAGE_KEY, pk);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect wallet');
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    disconnectFreighter();
    setConnected(false);
    setPublicKey(null);
    sessionStorage.removeItem(STORAGE_KEY);
  }, []);

  const signTransaction = useCallback(
    (xdr: string, networkPassphrase: string) => signXdr(xdr, networkPassphrase),
    []
  );

  return (
    <WalletContext.Provider
      value={{
        connected,
        publicKey,
        connecting,
        error,
        freighterInstalled,
        connect,
        disconnect,
        signTransaction,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside WalletProvider');
  return ctx;
}
