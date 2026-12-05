import { useEffect, useState } from 'react';
import {
  clearCapturedInstallPrompt,
  detectOS,
  getCapturedInstallPrompt,
  isAppInstalledFlag,
  subscribeInstallState,
  type DetectedOS,
} from '../utils/platform';

export function usePWAInstall() {
  const [hasPrompt, setHasPrompt] = useState(() => !!getCapturedInstallPrompt());
  const [isInstalled, setIsInstalled] = useState(() => isAppInstalledFlag());
  const [detectedOS] = useState<DetectedOS>(() => detectOS());

  useEffect(() => {
    const sync = () => {
      setHasPrompt(!!getCapturedInstallPrompt());
      setIsInstalled(isAppInstalledFlag());
    };
    sync();
    return subscribeInstallState(sync);
  }, []);

  const install = async () => {
    const promptEvent = getCapturedInstallPrompt();
    if (!promptEvent) return false;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      clearCapturedInstallPrompt();
      setIsInstalled(true);
      setHasPrompt(false);
      return true;
    }
    return false;
  };

  return {
    isInstallable: hasPrompt,
    isInstalled,
    isStandalone: isInstalled,
    isIOS: detectedOS === 'iOS' || detectedOS === 'iPadOS',
    detectedOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
