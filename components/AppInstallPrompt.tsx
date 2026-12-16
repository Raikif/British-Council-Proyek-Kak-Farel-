'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import styles from './AppInstallPrompt.module.css';

export default function AppInstallPrompt() {
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isIOSDevice =
      /iPad|iPhone|iPod/.test(navigator.platform) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(isIOSDevice);

    const handlePwaReady = () => {
      if (isIOSDevice) {
        setShowInstallPrompt(true);
      } else if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
        setShowInstallPrompt(true);
      }
    };

    window.addEventListener('pwa-install-ready', handlePwaReady);
    return () => window.removeEventListener('pwa-install-ready', handlePwaReady);
  }, []);

  const handleInstall = async () => {
    if (isIOS) {
      setIsInstalling(true);
      return;
    }
    if (typeof (window as any).installPWA === 'function') {
      setIsInstalling(true);
      try {
        const outcome = await (window as any).installPWA();
        setShowInstallPrompt(false);
        setIsInstalling(false);
        return outcome;
      } catch {
        setIsInstalling(false);
        setShowInstallPrompt(false);
      }
    }
  };

  const handleDismiss = () => {
    setShowInstallPrompt(false);
  };

  if (!showInstallPrompt) return null;

  return (
    <div className={styles.overlay} onClick={handleDismiss}>
      <div className={styles.card} onClick={(e) => e.stopPropagation()}>
        <div className={styles.icon}>
          <Image src="/logo.webp" alt="Logo" width={48} height={48} />
        </div>
        <div className={styles.content}>
          <h3 className={styles.title}>Unduh Aplikasi RuangKelas</h3>
          <p className={styles.description}>
            Install aplikasi RuangKelas di layar utama untuk belajar lebih cepat dan praktis, tanpa buka browser.
          </p>
        </div>
        <div className={styles.actions}>
          <button className={styles.dismissBtn} onClick={handleDismiss}>
            Nanti
          </button>
          <button
            className={`${styles.installBtn} ${isInstalling ? styles.installing : ''}`}
            onClick={handleInstall}
            disabled={isInstalling}
          >
            {isInstalling ? 'Memproses...' : isIOS ? 'Bagikan > Layar Utama' : 'Install Aplikasi'}
          </button>
        </div>
      </div>
    </div>
  );
}
