import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Maximize2,
  Share,
  Smartphone,
  Sparkles,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

type PromptMood = 'invite' | 'installing' | 'success' | 'guide' | 'declined';

const DISMISS_SESSION_KEY = 'mpos_install_prompt_dismissed_v1';
export const OPEN_INSTALL_PROMPT_EVENT = 'mpos:open-install-prompt';

export function openAppInstallPrompt() {
  window.dispatchEvent(new CustomEvent(OPEN_INSTALL_PROMPT_EVENT));
}

function EmotionFace({ mood }: { mood: PromptMood }) {
  const isSuccess = mood === 'success';
  const isInstalling = mood === 'installing';
  const isGuide = mood === 'guide';
  const isDeclined = mood === 'declined';

  return (
    <motion.div
      key={mood}
      initial={{ scale: 0.75, rotate: isSuccess ? -12 : 0, opacity: 0 }}
      animate={
        isSuccess
          ? { scale: [0.85, 1.16, 1], rotate: [0, -8, 8, -4, 0], opacity: 1 }
          : isInstalling
          ? { scale: [1, 1.07, 1], y: [0, -4, 0], opacity: 1 }
          : isDeclined
          ? { scale: 0.96, opacity: 1 }
          : { scale: 1, y: [0, -2, 0], opacity: 1 }
      }
      transition={
        isInstalling
          ? { duration: 0.9, repeat: Infinity, ease: 'easeInOut' }
          : isSuccess
          ? { duration: 0.75, ease: 'easeOut' }
          : { duration: 0.45, ease: 'easeOut' }
      }
      className="relative w-14 h-14 select-none shrink-0"
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-sm">
        <defs>
          <radialGradient id="mposMoodGrad" cx="35%" cy="30%" r="75%">
            <stop offset="0%" stopColor={isSuccess ? '#FEF08A' : isDeclined ? '#E2E8F0' : '#FDE68A'} />
            <stop offset="100%" stopColor={isSuccess ? '#F59E0B' : isDeclined ? '#94A3B8' : '#F59E0B'} />
          </radialGradient>
        </defs>
        <circle
          cx="32"
          cy="32"
          r="28"
          fill="url(#mposMoodGrad)"
          stroke="#FFFFFF"
          strokeWidth="3"
        />

        {/* Rosy cheeks for warm/happy moods */}
        {!isDeclined && (
          <>
            <ellipse cx="18" cy="36" rx="4.5" ry="2.8" fill="#FB7185" opacity={isSuccess ? 0.55 : 0.35} />
            <ellipse cx="46" cy="36" rx="4.5" ry="2.8" fill="#FB7185" opacity={isSuccess ? 0.55 : 0.35} />
          </>
        )}

        {/* Eyes */}
        {isSuccess ? (
          <>
            <path d="M18 27 Q22 21 26 27" fill="none" stroke="#1F2937" strokeWidth="3" strokeLinecap="round" />
            <path d="M38 27 Q42 21 46 27" fill="none" stroke="#1F2937" strokeWidth="3" strokeLinecap="round" />
          </>
        ) : isGuide ? (
          <>
            <circle cx="22" cy="26" r="3" fill="#1F2937" />
            <path d="M38 26 Q42 23 46 26" fill="none" stroke="#1F2937" strokeWidth="3" strokeLinecap="round" />
          </>
        ) : isInstalling ? (
          <>
            <circle cx="22" cy="25" r="3.4" fill="#1F2937" />
            <circle cx="23" cy="24" r="1.1" fill="#FFFFFF" />
            <circle cx="42" cy="25" r="3.4" fill="#1F2937" />
            <circle cx="43" cy="24" r="1.1" fill="#FFFFFF" />
          </>
        ) : isDeclined ? (
          <>
            <circle cx="22" cy="27" r="2.6" fill="#334155" />
            <circle cx="42" cy="27" r="2.6" fill="#334155" />
          </>
        ) : (
          <>
            <circle cx="22" cy="26" r="3.1" fill="#1F2937" />
            <circle cx="23" cy="25" r="1" fill="#FFFFFF" />
            <circle cx="42" cy="26" r="3.1" fill="#1F2937" />
            <circle cx="43" cy="25" r="1" fill="#FFFFFF" />
          </>
        )}

        {/* Mouth */}
        {isSuccess ? (
          <path
            d="M21 37 Q32 50 43 37 Z"
            fill="#991B1B"
            stroke="#1F2937"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        ) : isInstalling ? (
          <ellipse cx="32" cy="40" rx="5.5" ry="4" fill="#991B1B" stroke="#1F2937" strokeWidth="2.2" />
        ) : isDeclined ? (
          <path d="M24 41 Q32 37 40 41" fill="none" stroke="#334155" strokeWidth="2.6" strokeLinecap="round" />
        ) : (
          <path d="M22 37 Q32 45 42 37" fill="none" stroke="#1F2937" strokeWidth="2.8" strokeLinecap="round" />
        )}
      </svg>
    </motion.div>
  );
}

function CelebrationBurst() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2;
        const dist = 78 + (i % 3) * 28;
        const colors = ['#0D9A3D', '#22C29D', '#F59E0B', '#F43F5E', '#3B82F6', '#8B5CF6'];
        return {
          id: i,
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 10,
          rotate: (i % 2 === 0 ? 1 : -1) * (140 + i * 18),
          color: colors[i % colors.length],
          size: i % 3 === 0 ? 10 : 7,
          round: i % 2 === 0,
        };
      }),
    []
  );

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{ x: p.x, y: p.y, scale: [0, 1.2, 0.85], opacity: [1, 1, 0], rotate: p.rotate }}
          transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1], delay: (p.id % 4) * 0.04 }}
          style={{
            width: p.size,
            height: p.round ? p.size : p.size * 0.65,
            backgroundColor: p.color,
            borderRadius: p.round ? '9999px' : '2px',
          }}
          className="absolute block"
        />
      ))}
    </div>
  );
}

export function AppInstallPrompt() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState<PromptMood>('invite');

  // Auto-open install notification shortly after opening the app link
  useEffect(() => {
    if (isInstalled) return;
    try {
      if (sessionStorage.getItem(DISMISS_SESSION_KEY) === '1') return;
    } catch {
      // ignore storage errors
    }
    const timer = window.setTimeout(() => {
      setMood('invite');
      setOpen(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [isInstalled]);

  // Trigger joyful emotion when appinstalled event fires
  useEffect(() => {
    const onInstalled = () => {
      setMood('success');
      setOpen(true);
      try {
        sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
      } catch {
        // ignore
      }
    };
    const onOpenManual = () => {
      setMood(isInstalled ? 'success' : 'invite');
      setOpen(true);
    };
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener(OPEN_INSTALL_PROMPT_EVENT, onOpenManual);
    return () => {
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener(OPEN_INSTALL_PROMPT_EVENT, onOpenManual);
    };
  }, [isInstalled]);

  const handleClose = () => {
    try {
      sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setOpen(false);
  };

  const handleInstallAction = async () => {
    if (isInstallable) {
      setMood('installing');
      try {
        const accepted = await install();
        if (accepted) {
          setMood('success');
        } else {
          setMood('declined');
          window.setTimeout(() => setMood('invite'), 1600);
        }
      } catch {
        setMood('guide');
      }
      return;
    }
    setMood('guide');
  };

  const handleSimulateInstalledFeedback = () => {
    setMood('success');
    try {
      sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // ignore
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-[#0F2A1F]/45 backdrop-blur-[3px] p-0 sm:p-4 no-print"
          onClick={handleClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="mpos-install-title"
        >
          <motion.div
            initial={{ y: 48, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 40, scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full sm:max-w-[400px] bg-white rounded-t-[28px] sm:rounded-[28px] shadow-2xl border border-slate-100 overflow-hidden"
          >
            {/* Top decorative emerald-mint aura header */}
            <div className="relative bg-gradient-to-br from-[#0F2A1F] via-[#0D7E37] to-[#1EC896] px-6 pt-7 pb-6 text-white overflow-hidden">
              <div className="absolute -top-12 -right-12 w-36 h-36 rounded-full bg-white/10 blur-xl" />
              <div className="absolute -bottom-10 -left-10 w-32 h-32 rounded-full bg-emerald-200/15 blur-xl" />

              <button
                type="button"
                onClick={handleClose}
                aria-label="Tutup pemberitahuan install"
                className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="relative flex flex-col items-center text-center">
                <div className="relative flex items-center justify-center mb-3.5">
                  {mood === 'success' && <CelebrationBurst />}

                  {/* Professional 2-word APK App Logo */}
                  <motion.div
                    animate={
                      mood === 'installing'
                        ? { y: [0, -6, 0], scale: [1, 1.04, 1] }
                        : mood === 'success'
                        ? { scale: [1, 1.1, 1], rotate: [0, -3, 3, 0] }
                        : { y: [0, -3, 0] }
                    }
                    transition={
                      mood === 'installing'
                        ? { duration: 0.8, repeat: Infinity, ease: 'easeInOut' }
                        : mood === 'success'
                        ? { duration: 0.65, ease: 'easeOut' }
                        : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
                    }
                    className="w-24 h-24 rounded-[24px] overflow-hidden shadow-[0_16px_35px_-8px_rgba(0,0,0,0.45)] ring-4 ring-white/90 bg-[#0D9A3D] shrink-0"
                  >
                    <img
                      src="/pwa-512x512.png"
                      alt="MPOS Kasir"
                      className="w-full h-full object-cover"
                    />
                  </motion.div>

                  {/* Expressive animated emotion mascot beside the logo */}
                  <div className="absolute -bottom-2 -right-8">
                    <EmotionFace mood={mood} />
                  </div>
                </div>

                <h2 id="mpos-install-title" className="text-lg font-bold tracking-tight">
                  {mood === 'success'
                    ? 'Hore! Aplikasi Terpasang!'
                    : mood === 'installing'
                    ? 'Memasang MPOS Kasir...'
                    : mood === 'declined'
                    ? 'Tidak apa-apa, kapan saja!'
                    : mood === 'guide'
                    ? 'Pasang ke Layar Utama'
                    : 'Pasang Aplikasi MPOS Kasir'}
                </h2>
                <p className="mt-1 text-xs text-emerald-50/95 max-w-[300px] leading-relaxed">
                  {mood === 'success'
                    ? 'MPOS Kasir siap dibuka cepat langsung dari layar utama seperti aplikasi APK.'
                    : mood === 'installing'
                    ? 'Mohon tunggu sebentar, sistem sedang menyiapkan ikon di layar utama.'
                    : mood === 'declined'
                    ? 'Anda bisa memasang aplikasi kapan saja lewat tombol Instal di footer atau menu.'
                    : mood === 'guide'
                    ? 'Ikuti langkah singkat berikut untuk memasang MPOS Kasir ke perangkat Anda.'
                    : 'Buka lebih cepat dalam tampilan layar penuh seperti APK langsung dari layar utama.'}
                </p>
              </div>
            </div>

            {/* Body */}
            <div className="px-6 py-5 space-y-4">
              {mood === 'guide' ? (
                <div className="space-y-3">
                  {isIOS ? (
                    <ol className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-[#E3F5EA] text-[#0D9A3D] font-bold flex items-center justify-center shrink-0">
                          1
                        </span>
                        <span>
                          Ketuk ikon <strong className="inline-flex items-center gap-0.5"><Share className="w-3 h-3" /> Bagikan</strong> di toolbar bawah Safari.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-[#E3F5EA] text-[#0D9A3D] font-bold flex items-center justify-center shrink-0">
                          2
                        </span>
                        <span>
                          Gulir lalu pilih <strong>Tambahkan ke Layar Utama</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-[#E3F5EA] text-[#0D9A3D] font-bold flex items-center justify-center shrink-0">
                          3
                        </span>
                        <span>
                          Ketuk <strong>Tambah</strong>, ikon <strong>MPOS Kasir</strong> langsung muncul di layar utama.
                        </span>
                      </li>
                    </ol>
                  ) : (
                    <ol className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-[#E3F5EA] text-[#0D9A3D] font-bold flex items-center justify-center shrink-0">
                          1
                        </span>
                        <span>
                          Buka link aplikasi di browser <strong>Google Chrome</strong> atau <strong>Microsoft Edge</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-[#E3F5EA] text-[#0D9A3D] font-bold flex items-center justify-center shrink-0">
                          2
                        </span>
                        <span>
                          Ketuk menu <strong>⋮</strong> (kanan atas) atau ikon <strong className="inline-flex items-center gap-0.5"><ExternalLink className="w-3 h-3" /> Instal</strong> di bilah alamat.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-[#E3F5EA] text-[#0D9A3D] font-bold flex items-center justify-center shrink-0">
                          3
                        </span>
                        <span>
                          Pilih <strong>Instal aplikasi / Tambahkan ke layar utama</strong> agar tampil seperti APK.
                        </span>
                      </li>
                    </ol>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleSimulateInstalledFeedback}
                      className="flex-1 h-11 rounded-full bg-[#0D9A3D] hover:bg-[#0B8333] text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Sudah Dipasang
                    </button>
                    <button
                      type="button"
                      onClick={handleClose}
                      className="px-4 h-11 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Nanti
                    </button>
                  </div>
                </div>
              ) : mood === 'success' ? (
                <div className="space-y-4 text-center">
                  <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#0D9A3D]">
                    <Sparkles className="w-4 h-4" />
                    <span>Terima kasih sudah memasang MPOS Kasir!</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="w-full h-11 rounded-full bg-[#0D9A3D] hover:bg-[#0B8333] text-white text-sm font-semibold cursor-pointer transition-colors"
                  >
                    Mulai Gunakan
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-2xl bg-[#F2F8F4] py-2.5 px-2">
                      <Zap className="w-4 h-4 text-[#0D9A3D] mx-auto" />
                      <div className="mt-1 text-[11px] font-semibold text-[#0F2A1F]">Instan</div>
                    </div>
                    <div className="rounded-2xl bg-[#F2F8F4] py-2.5 px-2">
                      <Maximize2 className="w-4 h-4 text-[#0D9A3D] mx-auto" />
                      <div className="mt-1 text-[11px] font-semibold text-[#0F2A1F]">Layar Penuh</div>
                    </div>
                    <div className="rounded-2xl bg-[#F2F8F4] py-2.5 px-2">
                      <WifiOff className="w-4 h-4 text-[#0D9A3D] mx-auto" />
                      <div className="mt-1 text-[11px] font-semibold text-[#0F2A1F]">Siap Offline</div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => void handleInstallAction()}
                      disabled={mood === 'installing'}
                      className="w-full h-12 rounded-full bg-gradient-to-r from-[#0D9A3D] to-[#1EB894] hover:brightness-105 text-white text-sm font-bold shadow-[0_12px_24px_-8px_rgba(13,154,61,0.5)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-75 transition-all"
                    >
                      {isIOS ? (
                        <Smartphone className="w-4 h-4" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      {mood === 'installing'
                        ? 'Menyiapkan Aplikasi...'
                        : isIOS
                        ? 'Cara Pasang di iOS'
                        : 'Install Aplikasi'}
                    </button>
                    <button
                      type="button"
                      onClick={handleClose}
                      className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer"
                    >
                      Nanti saja
                    </button>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
