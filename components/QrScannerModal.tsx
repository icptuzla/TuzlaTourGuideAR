import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Trophy } from 'lucide-react';
import { Language } from '../types';
import { findQuestTargetFromQr } from '../utils/qrMatcher';
import { Preferences } from '@capacitor/preferences';

export interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  unlockedRewards: string[];
  onRewardFound: (id: string, qrPayload: string) => Promise<{ ok: boolean; code?: string }>;
  onAuthRequired?: () => void;
  isUtilityMode?: boolean;
  enableInfiniteAnimations?: boolean;
  scannerFps?: number;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  isOpen,
  onClose,
  lang,
  unlockedRewards,
  onRewardFound,
  onAuthRequired,
  isUtilityMode = false,
  enableInfiniteAnimations = true,
  scannerFps = 15,
}) => {
  const [scannerFeedback, setScannerFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const scanInProgressRef = useRef(false);
  const scannerContainerId = 'map-quest-reader';

  // Scanner initialization lifecycle
  useEffect(() => {
    let cancelled = false;
    if (isOpen) {
      // Delay to let AnimatePresence spring animation render and size the container
      const timer = setTimeout(() => {
        if (!cancelled) startScanner();
      }, 350);
      return () => {
        cancelled = true;
        clearTimeout(timer);
        stopScanner();
      };
    } else {
      stopScanner();
    }
    return () => {
      cancelled = true;
      stopScanner();
    };
  }, [isOpen]);

  const startScanner = async () => {
    const container = document.getElementById(scannerContainerId);
    if (!container) {
      console.warn('[QR Scanner] Container not found:', scannerContainerId);
      onClose();
      return;
    }

    // Stop any existing scanner instance first
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
        html5QrCodeRef.current.clear();
      } catch (_) {
        /* ignore cleanup errors */
      }
      html5QrCodeRef.current = null;
    }

    try {
      const html5QrCode = new Html5Qrcode(scannerContainerId, { verbose: false });
      html5QrCodeRef.current = html5QrCode;

      const onScanSuccess = async (decodedText: string) => {
        const trimmedText = decodedText?.trim() ?? '';
        const target = findQuestTargetFromQr(trimmedText);

        if (!target) {
          setScannerFeedback({
            text:
              lang === 'bs'
                ? 'Pogrešan QR kod. Skenirajte QR kod s pravog mjesta.'
                : 'Wrong QR code. Scan the QR code for the correct location.',
            type: 'error',
          });
          return;
        }

        if (scanInProgressRef.current) return;
        if (unlockedRewards.includes(target.id)) {
          setScannerFeedback({
            text:
              lang === 'bs'
                ? `${target.name.bs} je već otključan.`
                : `${target.name.en} is already unlocked.`,
            type: 'success',
          });
          setTimeout(() => setScannerFeedback(null), 3000);
          onClose();
          return;
        }

        scanInProgressRef.current = true;
        try {
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
              navigator.vibrate([100, 50, 100]);
            } catch (_) {}
          }

          const result = await onRewardFound(target.id, trimmedText);
          if (!result.ok) {
            const requiresAuth = result.code === 'auth_required';
            setScannerFeedback({
              text: requiresAuth
                ? (lang === 'bs' ? 'Prijavite se da sačuvate napredak.' : 'Sign in to save your quest progress.')
                : (lang === 'bs' ? 'Lokacija nije potvrđena. Provjerite GPS i pokušajte ponovo.' : 'Location could not be verified. Check GPS and try again.'),
              type: 'error',
            });
            if (requiresAuth) {
              setTimeout(() => {
                onClose();
                onAuthRequired?.();
              }, 900);
            }
            return;
          }

          try {
            const { value } = await Preferences.get({ key: 'tuzla_scan_ledger' });
            const ledger = value ? JSON.parse(value) as { id: string; timestamp: string }[] : [];
            if (!ledger.some((entry) => entry.id === target.id)) {
              const now = new Date();
              const locale = lang === 'bs' ? 'bs-BA' : 'en-US';
              const timestamp = `${now.toLocaleDateString(locale, { month: 'short', day: 'numeric' })}, ${now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`;
              await Preferences.set({
                key: 'tuzla_scan_ledger',
                value: JSON.stringify([{ id: target.id, timestamp }, ...ledger]),
              });
            }
          } catch (error) {
            console.warn('[QR Scanner] Ledger update skipped:', error);
          }

          setScannerFeedback({
            text: lang === 'bs'
              ? `Nagrada za ${target.name.bs} otključana!`
              : `Reward unlocked for ${target.name.en}!`,
            type: 'success',
          });
          setTimeout(() => setScannerFeedback(null), 3000);
          onClose();
        } finally {
          scanInProgressRef.current = false;
        }
      };

      const qrConfig = {
        fps: Math.max(scannerFps, 20),
        qrbox: { width: Math.min(window.innerWidth * 0.7, 260), height: Math.min(window.innerWidth * 0.7, 260) },
        disableFlip: false,
      };

      try {
        await html5QrCode.start({ facingMode: 'environment' }, qrConfig, onScanSuccess, () => {});
      } catch (err) {
        console.warn('[QR Scanner] Environment camera failed, trying fallback to any camera...', err);
        try {
          const devices = await Html5Qrcode.getCameras();
          if (devices && devices.length > 0) {
            await html5QrCode.start(devices[0].id, qrConfig, onScanSuccess, () => {});
          } else {
            throw new Error('No cameras found on device.');
          }
        } catch (fallbackErr) {
          console.error('[QR Scanner] Fallback failed:', fallbackErr);
          onClose();
          setScannerFeedback({ text: 'Camera error: Could not access camera', type: 'error' });
          setTimeout(() => setScannerFeedback(null), 3000);
        }
      }
    } catch (err) {
      console.error('[QR Scanner] Initialization error:', err);
      onClose();
    }
  };

  const stopScanner = async () => {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
        html5QrCodeRef.current.clear();
      } catch (_) {
        /* ignore stop errors */
      }
      html5QrCodeRef.current = null;
    }
  };

  return (
    <>
      {/* SCANNER OVERLAY */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 100 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 100 }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed inset-0 z-[2000] bg-black flex flex-col pt-32"
          >
            {/* LASER SCANNER FRAME */}
            <div className="relative w-full h-[40vh] flex flex-col items-center justify-center mb-12">
              {!isUtilityMode && (
                <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-12 bg-amber-500/10 blur-[40px] rounded-full" />
              )}

              <div className="relative w-72 h-72">
                {/* Real Camera Feed */}
                <div
                  id={scannerContainerId}
                  className="absolute inset-0 rounded-2xl overflow-clip bg-black border-2 border-white/10 shadow-[0_0_80px_rgba(245,158,11,0.1)]"
                  style={{ backgroundColor: 'black', minWidth: '280px', minHeight: '280px' }}
                />

                {/* Cyber Frame Decor */}
                <div className="absolute -inset-4 border-2 border-white/5 rounded-[2.5rem] pointer-events-none" />
                <div
                  className={`absolute -inset-1 border border-amber-500/50 rounded-[1.5rem] pointer-events-none ${
                    enableInfiniteAnimations ? 'animate-pulse' : ''
                  }`}
                />

                {/* Corner Accents */}
                <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-amber-500 rounded-tl-2xl" />
                <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-amber-500 rounded-tr-2xl" />
                <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-amber-500 rounded-bl-2xl" />
                <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-amber-500 rounded-br-2xl" />

                {/* Animated Laser line with blur trail */}
                {enableInfiniteAnimations ? (
                  <motion.div
                    animate={{ top: ['0%', '100%', '0%'] }}
                    transition={{ duration: 2.5, repeat: Infinity, ease: 'linear' }}
                    className="absolute left-0 w-full h-1 bg-gradient-to-r from-transparent via-amber-500 to-transparent z-10"
                  >
                    <div className="absolute inset-0 bg-amber-400 blur-sm opacity-50" />
                  </motion.div>
                ) : (
                  <div className="absolute left-0 top-1/2 w-full h-1 -translate-y-1/2 bg-gradient-to-r from-transparent via-amber-500 to-transparent z-10" />
                )}
              </div>

              <div className="mt-8 flex flex-col items-center">
                <span className="text-amber-400 font-black text-xs uppercase tracking-[0.3em] mb-2 animate-pulse">
                  Scanning Signal
                </span>
                <span className="text-white/40 text-[10px] font-bold uppercase tracking-widest text-center px-12 leading-relaxed">
                  Position QR code within the frame to unlock rewards
                </span>
              </div>
            </div>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="absolute bottom-8 left-1/2 -translate-x-1/2 w-16 h-16 bg-white/10 hover:bg-white/20 backdrop-blur-2xl border border-white/20 rounded-3xl flex items-center justify-center text-white shadow-2xl active:scale-90 transition-all"
            >
              <X className="w-8 h-8" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SCANNER FEEDBACK TOAST */}
      <AnimatePresence>
        {scannerFeedback && (
          <motion.div
            initial={{ y: 50, opacity: 0, scale: 0.95 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 50, opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 370, damping: 24 }}
            className={`fixed bottom-24 left-6 right-6 z-[3000] p-5 rounded-3xl shadow-[0_20px_50px_rgba(15,23,42,0.35)] flex items-center gap-4 ${
              scannerFeedback.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'
            }`}
          >
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                scannerFeedback.type === 'success' ? 'bg-white/20' : 'bg-white/20'
              }`}
            >
              {scannerFeedback.type === 'success' ? (
                <Trophy className="w-6 h-6 text-white" />
              ) : (
                <X className="w-6 h-6 text-white" />
              )}
            </div>
            <div className="flex-1">
              <span className="text-[10px] font-black uppercase tracking-widest block mb-1">
                {scannerFeedback.type === 'success'
                  ? lang === 'bs'
                    ? 'Čestitamo'
                    : 'Congratulations'
                  : lang === 'bs'
                  ? 'Greška skeniranja'
                  : 'Scan error'}
              </span>
              <span className="text-base font-black uppercase leading-none tracking-tight">
                {scannerFeedback.text}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

    </>
  );
};
