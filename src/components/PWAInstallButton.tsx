import React from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { openAppInstallPrompt } from './AppInstallPrompt.tsx';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS } = usePWAInstall();

  if (isInstalled) return null;

  return (
    <button
      type="button"
      onClick={openAppInstallPrompt}
      className={`flex items-center gap-2 rounded-full font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        isInstallable
          ? compact
            ? 'px-3 py-1.5 text-xs bg-white/15 text-white hover:bg-white/25'
            : 'px-3.5 py-1.5 text-xs bg-[#0D9A3D] text-white hover:bg-[#0B8333]'
          : compact
          ? 'px-3 py-1.5 text-xs bg-white/10 text-white hover:bg-white/20'
          : 'px-3 py-1.5 text-xs border border-[#CBEAD5] bg-[#EFF5F1] text-[#0D9A3D] hover:bg-[#DFF3E6]'
      }`}
    >
      {isIOS ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
      {isIOS ? 'Pasang iOS' : 'Install App'}
    </button>
  );
}
