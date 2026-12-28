interface TelegramBackButton {
  isVisible?: boolean;
  show: () => void;
  hide: () => void;
  onClick: (callback: () => void) => void;
  offClick: (callback: () => void) => void;
}

interface TelegramMainButton {
  text: string;
  show: () => void;
  hide: () => void;
  setText: (text: string) => void;
  onClick: (callback: () => void) => void;
  offClick: (callback: () => void) => void;
}

interface TelegramWebApp {
  ready: () => void;
  expand: () => void;
  close?: () => void;
  enableClosingConfirmation?: () => void;
  colorScheme?: 'light' | 'dark';
  platform?: string;
  version?: string;
  initData?: string;
  initDataUnsafe?: {
    user?: {
      id: number;
      first_name: string;
      last_name?: string;
      username?: string;
    };
  };
  BackButton?: TelegramBackButton;
  MainButton?: TelegramMainButton;
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
  };
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  setBottomBarColor?: (color: string) => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function isInTelegram(): boolean {
  const tg = getTelegramWebApp();
  return Boolean(tg && tg.initData && tg.initData.length > 0);
}

export function getTelegramUser(): { id: number; firstName: string; username?: string } | null {
  const user = getTelegramWebApp()?.initDataUnsafe?.user;
  if (!user || !user.first_name) return null;
  return {
    id: user.id,
    firstName: user.first_name,
    username: user.username,
  };
}

export function initTelegramWebApp(isDark: boolean): void {
  const tg = getTelegramWebApp();
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
    const bg = isDark ? '#06090F' : '#F2F5F9';
    tg.setHeaderColor?.(bg);
    tg.setBackgroundColor?.(bg);
    tg.setBottomBarColor?.(bg);
    tg.enableClosingConfirmation?.();
  } catch {
    // Ignore when running outside Telegram client
  }
}

export function syncTelegramBackButton(visible: boolean, onBack: () => void): () => void {
  const bb = getTelegramWebApp()?.BackButton;
  if (!bb) return () => {};
  try {
    if (visible) {
      bb.onClick(onBack);
      bb.show();
      return () => {
        try {
          bb.offClick(onBack);
          bb.hide();
        } catch {
          // Ignore cleanup errors outside Telegram
        }
      };
    }
    bb.hide();
  } catch {
    // Ignore outside Telegram
  }
  return () => {};
}

export function getTelegramColorScheme(): 'light' | 'dark' | null {
  const tg = getTelegramWebApp();
  if (!tg || !isInTelegram()) return null;
  return tg.colorScheme ?? null;
}

export function hapticImpact(style: 'light' | 'medium' | 'soft' = 'light'): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred(style);
  } catch {
    // Ignore outside Telegram
  }
}

export function hapticSuccess(): void {
  try {
    getTelegramWebApp()?.HapticFeedback?.notificationOccurred('success');
  } catch {
    // Ignore outside Telegram
  }
}
