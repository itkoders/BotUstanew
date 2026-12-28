import { useCallback, useEffect, useState } from 'react';

export interface AccountEntitlements {
  userId: string;
  planId: string;
  planName: string;
  planEmoji: string;
  planBadge: string;
  isDefaultFree: boolean;
  isExpired: boolean;
  expiresAtMs: number;
  maxBots: number;
  maxSubscribers: number;
  features: string[];
  aiDailyLimit: number;
  aiUsedToday: number;
  aiRemainingToday: number;
  platformAiReady: boolean;
  platformAiProvider: string;
  platformAiModel: string;
}

export interface EntitlementsState {
  loaded: boolean;
  signedIn: boolean;
  isOwner: boolean;
  entitlements: AccountEntitlements | null;
  hasFeature: (key: string) => boolean;
  refresh: () => void;
}

export function useEntitlements(): EntitlementsState {
  const [loaded, setLoaded] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [entitlements, setEntitlements] = useState<AccountEntitlements | null>(null);

  const load = useCallback(() => {
    fetch('/api/account/entitlements', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => res.json())
      .then(
        (json: {
          ok?: boolean;
          signedIn?: boolean;
          isOwner?: boolean;
          entitlements?: AccountEntitlements;
        }) => {
          if (!json?.ok) return;
          setSignedIn(Boolean(json.signedIn));
          setIsOwner(Boolean(json.isOwner));
          if (json.entitlements) setEntitlements(json.entitlements);
        },
      )
      .catch(() => {
        // Offline safe fallback
      })
      .finally(() => {
        setLoaded(true);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const hasFeature = useCallback(
    (key: string): boolean => {
      if (isOwner) return true;
      // Fail closed: premium UI stays hidden until the server confirms entitlement.
      if (!loaded || !signedIn || !entitlements) return false;
      return entitlements.features.includes(key);
    },
    [entitlements, isOwner, loaded, signedIn],
  );

  return { loaded, signedIn, isOwner, entitlements, hasFeature, refresh: load };
}
