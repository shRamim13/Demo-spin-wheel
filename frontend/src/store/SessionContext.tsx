import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

interface Session {
  deviceHash: string;
  fingerprint: string;
  playerId?: string;
  phone?: string;
  setPlayer: (playerId: string, phone: string) => void;
  logout: () => void;
}

const SessionContext = createContext<Session | null>(null);

const DEV_KEY = 'walton_device';
const FP_KEY = 'walton_fp';

function randomId(): string {
  return crypto.randomUUID();
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [deviceHash] = useState(() => localStorage.getItem(DEV_KEY) || (() => {
    const id = randomId();
    localStorage.setItem(DEV_KEY, id);
    return id;
  })());
  const [fingerprint] = useState(() => localStorage.getItem(FP_KEY) || (() => {
    const id = randomId();
    localStorage.setItem(FP_KEY, id);
    return id;
  })());
  const [playerId, setPlayerId] = useState<string | undefined>(() => localStorage.getItem('walton_player') || undefined);
  const [phone, setPhone] = useState<string | undefined>(() => localStorage.getItem('walton_phone') || undefined);

  useEffect(() => {
    if (playerId) localStorage.setItem('walton_player', playerId);
    else localStorage.removeItem('walton_player');
    if (phone) localStorage.setItem('walton_phone', phone);
  }, [playerId, phone]);

  const value = useMemo<Session>(
    () => ({
      deviceHash,
      fingerprint,
      playerId,
      phone,
      setPlayer: (id: string, p: string) => {
        setPlayerId(id);
        setPhone(p);
      },
      logout: () => {
        setPlayerId(undefined);
        setPhone(undefined);
      },
    }),
    [deviceHash, fingerprint, playerId, phone],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession outside provider');
  return ctx;
}