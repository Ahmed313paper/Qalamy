export type DetectedOS =
  | 'Android'
  | 'HarmonyOS'
  | 'iOS'
  | 'iPadOS'
  | 'Windows'
  | 'macOS'
  | 'Linux';

/**
 * PWABuilder-ready APK download link for Android & HarmonyOS devices.
 */
export const QALAMI_APK_URL =
  'https://github.com/Ahmed313paper/project/releases/download/v1.5/default.apk';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/**
 * Pure OS detector tested across Android, HarmonyOS, iOS, iPadOS, Windows, macOS, and Linux.
 */
export function detectOSFromSignals(
  userAgent: string,
  maxTouchPoints = 0,
  platform = ''
): DetectedOS {
  const ua = userAgent || '';
  const plat = platform || '';

  if (/HarmonyOS/i.test(ua)) {
    return 'HarmonyOS';
  }
  if (/Android/i.test(ua)) {
    return 'Android';
  }
  if (/iPhone|iPod/i.test(ua)) {
    return 'iOS';
  }
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1)) {
    return 'iPadOS';
  }
  if (/Windows|Win32|Win64|WOW64/i.test(ua) || /Win/i.test(plat)) {
    return 'Windows';
  }
  if (/Macintosh|Mac OS X|MacIntel/i.test(ua) || /Mac/i.test(plat)) {
    return 'macOS';
  }
  return 'Linux';
}

export function detectOS(): DetectedOS {
  if (typeof navigator === 'undefined') return 'Linux';
  return detectOSFromSignals(
    navigator.userAgent,
    navigator.maxTouchPoints || 0,
    navigator.platform || ''
  );
}

export function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  );
}

export async function refreshQalamiAppCaches(): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
    }
  } catch {
    // Ignore environments without CacheStorage / Service Worker
  }
}

// Module-level beforeinstallprompt capture so prompts are never missed between tab switches
let capturedInstallPrompt: BeforeInstallPromptEvent | null = null;
let capturedInstalled = false;
const promptListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  capturedInstalled = checkIsStandalone();
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    capturedInstallPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((cb) => cb());
  });
  window.addEventListener('appinstalled', () => {
    capturedInstalled = true;
    capturedInstallPrompt = null;
    promptListeners.forEach((cb) => cb());
  });
}

export function getCapturedInstallPrompt(): BeforeInstallPromptEvent | null {
  return capturedInstallPrompt;
}

export function clearCapturedInstallPrompt(): void {
  capturedInstallPrompt = null;
  promptListeners.forEach((cb) => cb());
}

export function isAppInstalledFlag(): boolean {
  return capturedInstalled || checkIsStandalone();
}

export function subscribeInstallState(listener: () => void): () => void {
  promptListeners.add(listener);
  return () => {
    promptListeners.delete(listener);
  };
}
