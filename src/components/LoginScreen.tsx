import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  MailCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

type AuthMode = 'login' | 'register' | 'reset';

/** Crisp floating-label outlined input matching the attached mobile login UI reference */
function FloatingInput({
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  autoComplete,
  required,
  maxLength,
  rightSlot,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  maxLength?: number;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div className="relative pt-2">
      <span className="absolute top-0 left-3.5 px-1.5 bg-white text-[10px] font-semibold tracking-wider uppercase text-slate-500 z-10">
        {label}
      </span>
      <input
        type={type}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        maxLength={maxLength}
        className={`w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#3B42F6] focus:ring-2 focus:ring-[#3B42F6]/15 transition-colors ${
          rightSlot ? 'pr-11' : ''
        }`}
      />
      {rightSlot && (
        <div className="absolute right-3 top-1/2 mt-1 -translate-y-1/2">{rightSlot}</div>
      )}
    </div>
  );
}

/** Flowing cobalt-blue wave header SVG matching the attached mobile login reference */
function LoginWaveHeader({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="relative w-full h-[215px] overflow-hidden select-none">
      <svg
        viewBox="0 0 390 215"
        preserveAspectRatio="none"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="reLoginWaveGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4F54FF" />
            <stop offset="55%" stopColor="#3B42F6" />
            <stop offset="100%" stopColor="#262EE0" />
          </linearGradient>
        </defs>
        <path
          d="M0,0 L278,0 C266,24 292,38 338,24 C370,15 390,34 388,64 C385,96 346,96 312,102 C258,112 246,162 184,186 C116,212 48,196 0,162 Z"
          fill="url(#reLoginWaveGrad)"
        />
      </svg>

      {/* Brand logo & greeting floating cleanly inside the wave */}
      <div className="absolute inset-x-0 top-0 px-7 pt-8 flex items-start justify-between">
        <div className="text-white">
          <div className="text-sm font-medium text-indigo-100">{kicker}</div>
          <h1 className="mt-1 text-[34px] font-bold tracking-tight leading-none">{title}</h1>
        </div>
        <div className="w-11 h-11 rounded-2xl bg-white/95 shadow-sm p-1.5 flex items-center justify-center shrink-0">
          <img
            src="/assets/aistudio/Futuristic_RUANG_ENTER_Logo_febb8853.png"
            alt="MPOS Kasir"
            className="w-full h-full object-contain brightness-0"
            style={{ filter: 'brightness(0) saturate(100%) invert(24%) sepia(93%) saturate(3850%) hue-rotate(234deg) brightness(96%) contrast(98%)' }}
          />
        </div>
      </div>
    </div>
  );
}

export function LoginScreen() {
  const { signIn, signInWithEmail, registerWithEmail, resetPassword, authBusy } = useApp();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [acceptTerms, setAcceptTerms] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setInfo(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Masukkan alamat email yang valid.');
      return;
    }

    if (mode === 'reset') {
      const res = await resetPassword(cleanEmail);
      if (res.ok) {
        setInfo('Tautan reset password telah dikirim ke email Anda (cek juga folder spam).');
      } else {
        setError(res.error || 'Gagal mengirim tautan reset password.');
      }
      return;
    }

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setError('Masukkan nama lengkap atau nama usaha.');
        return;
      }
      if (password.length < 8) {
        setError('Password minimal 8 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi password tidak cocok.');
        return;
      }
      if (!acceptTerms) {
        setError('Setujui ketentuan penggunaan aplikasi terlebih dahulu.');
        return;
      }
      const res = await registerWithEmail(name, cleanEmail, password);
      if (!res.ok) {
        setError(res.error || 'Gagal membuat akun.');
      }
      return;
    }

    if (!password) {
      setError('Masukkan password Anda.');
      return;
    }
    const res = await signInWithEmail(cleanEmail, password, rememberMe);
    if (!res.ok) {
      setError(res.error || 'Gagal masuk.');
    }
  };

  const kicker =
    mode === 'login' ? 'Selamat Datang,' : mode === 'register' ? 'Halo,' : 'Pemulihan Akun,';
  const heading = mode === 'login' ? 'Masuk!' : mode === 'register' ? 'Daftar!' : 'Reset!';

  const authFormBody = (
    <>
      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          {error}
        </div>
      )}
      {info && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0D9A3D] mt-0.5" />
          <span>{info}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'register' && (
          <FloatingInput
            label="Nama Lengkap / Usaha"
            value={name}
            onChange={setName}
            placeholder="Contoh: Budi Santoso"
            maxLength={80}
            required
          />
        )}

        <FloatingInput
          label="Alamat Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          placeholder="nama@email.com"
          required
        />

        {mode !== 'reset' && (
          <FloatingInput
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={setPassword}
            placeholder={mode === 'register' ? 'Minimal 8 karakter' : '••••••••'}
            required
            rightSlot={
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="text-slate-400 hover:text-[#3B42F6] cursor-pointer p-1"
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : mode === 'login' ? (
                  <Lock className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            }
          />
        )}

        {mode === 'register' && (
          <FloatingInput
            label="Konfirmasi Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Ulangi password"
            required
          />
        )}

        {/* Remember / Forgot row matching reference toggle aesthetic */}
        {mode === 'login' && (
          <div className="flex items-center justify-between pt-1 text-xs">
            <button
              type="button"
              onClick={() => setRememberMe((v) => !v)}
              className="inline-flex items-center gap-2 text-slate-600 cursor-pointer"
            >
              <span
                className={`w-8 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                  rememberMe ? 'bg-[#3B42F6] justify-end' : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
              </span>
              <span>Ingat saya</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('reset')}
              className="font-medium text-slate-600 hover:text-[#3B42F6] cursor-pointer"
            >
              Lupa password?
            </button>
          </div>
        )}

        {mode === 'register' && (
          <button
            type="button"
            onClick={() => setAcceptTerms((v) => !v)}
            className="inline-flex items-center gap-2 pt-1 text-xs text-slate-600 cursor-pointer text-left"
          >
            <span
              className={`w-8 h-4 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                acceptTerms ? 'bg-[#3B42F6] justify-end' : 'bg-slate-300 justify-start'
              }`}
            >
              <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
            </span>
            <span>Saya menyetujui kebijakan &amp; syarat penggunaan</span>
          </button>
        )}

        {/* Pill primary submit button matching cobalt wave reference on both mobile & desktop */}
        <div className="pt-2 flex justify-center">
          <button
            type="submit"
            disabled={authBusy}
            className="w-[74%] rounded-full flex items-center justify-center gap-2 py-3 px-6 text-sm font-semibold text-white bg-gradient-to-r from-[#4F54FF] to-[#3B42F6] shadow-[0_12px_24px_-8px_rgba(59,66,246,0.58)] hover:brightness-105 transition-all disabled:opacity-50 cursor-pointer active:scale-[0.98]"
          >
            {authBusy
              ? 'Memproses...'
              : mode === 'login'
              ? 'Masuk'
              : mode === 'register'
              ? 'Daftar'
              : 'Kirim Tautan Reset'}
          </button>
        </div>
      </form>

      {mode === 'reset' ? (
        <button
          type="button"
          onClick={() => switchMode('login')}
          className="mt-5 w-full text-center text-xs font-semibold text-slate-600 hover:text-[#3B42F6] cursor-pointer"
        >
          Kembali ke halaman Masuk
        </button>
      ) : (
        <div className="mt-6 space-y-4">
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div className="flex-1 h-px bg-slate-200" />
            <span>atau</span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          <button
            type="button"
            onClick={() => signIn(rememberMe)}
            disabled={authBusy}
            className="w-full rounded-full flex items-center justify-center gap-2.5 border border-slate-300 bg-white text-slate-700 py-2.5 px-4 text-sm font-medium hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path fill="#EA4335" d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.71 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5 12 5z" />
              <path fill="#4285F4" d="M23.49 12.27c0-.81-.07-1.59-.21-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.76 2.91c2.2-2.02 3.66-5 3.66-8.73z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.76-2.91c-1.04.7-2.37 1.11-3.52 1.11-2.86 0-5.29-2.31-6.16-5.09l-3.66 2.84C3.99 20.53 7.7 23 12 23z" />
            </svg>
            <span>Lanjutkan dengan Google</span>
          </button>

          <p className="text-center text-xs text-slate-500">
            {mode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
              className="font-semibold text-[#3B42F6] underline underline-offset-2 cursor-pointer"
            >
              {mode === 'login' ? 'Daftar' : 'Masuk'}
            </button>
          </p>
        </div>
      )}
    </>
  );

  return (
    <div className="min-h-screen relative isolate flex flex-col lg:items-center lg:justify-center bg-white lg:bg-transparent lg:px-6 lg:py-10">
      {/* Desktop teal-to-cobalt gradient backdrop echoing the mobile login reference presentation */}
      <div
        aria-hidden="true"
        className="hidden lg:block fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(125deg, #1b9db4 0%, #2b6cc4 48%, #343d9d 100%)',
        }}
      />

      {/* Unified Auth Card (edge-to-edge on mobile, sculpted rounded-3xl card on desktop) */}
      <div className="relative z-10 w-full flex-1 lg:flex-none lg:max-w-[430px] bg-white lg:rounded-[30px] lg:shadow-[0_28px_70px_-20px_rgba(14,22,74,0.5)] overflow-hidden flex flex-col justify-between">
        <div>
          <LoginWaveHeader kicker={kicker} title={heading} />
          <div className="px-7 sm:px-8 pt-4 pb-6 w-full">{authFormBody}</div>
        </div>
        <footer className="px-6 py-5 text-center text-[11px] text-slate-400">
          @2026 Copyright Enter Tec
        </footer>
      </div>
    </div>
  );
}

export function EmailVerificationScreen() {
  const { user, authBusy, checkEmailVerified, resendVerificationEmail, logout } = useApp();

  return (
    <div className="min-h-screen relative isolate flex items-center justify-center px-6 py-12">
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(125deg, #1b9db4 0%, #2b6cc4 48%, #343d9d 100%)',
        }}
      />
      <div className="relative z-10 w-full max-w-md bg-white shadow-[0_28px_70px_-20px_rgba(14,22,74,0.45)] rounded-[30px] p-8 text-center space-y-5">
        <div className="w-12 h-12 rounded-full bg-indigo-50 border border-indigo-200 flex items-center justify-center mx-auto">
          <MailCheck className="w-6 h-6 text-[#3B42F6]" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Verifikasi Email Anda</h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Kami telah mengirimkan tautan verifikasi ke{' '}
            <strong className="text-slate-900">{user?.email}</strong>. Klik tautan tersebut (periksa juga folder spam) untuk membuka akses penuh ke database privat Anda.
          </p>
        </div>

        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            onClick={checkEmailVerified}
            disabled={authBusy}
            className="w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-[#4F54FF] to-[#3B42F6] text-white text-sm font-semibold shadow-[0_10px_22px_-8px_rgba(59,66,246,0.52)] hover:brightness-105 disabled:opacity-50 cursor-pointer"
          >
            {authBusy ? 'Memeriksa...' : 'Saya Sudah Verifikasi — Lanjutkan'}
          </button>
          <button
            type="button"
            onClick={resendVerificationEmail}
            disabled={authBusy}
            className="w-full py-2.5 px-4 rounded-full border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            Kirim Ulang Email Verifikasi
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full py-2 text-xs font-medium text-slate-500 hover:text-[#3B42F6] cursor-pointer"
          >
            Keluar / Ganti Akun
          </button>
        </div>

        <div className="pt-4 border-t border-slate-100 text-xs text-slate-400">
          @2026 Copyright Enter Tec
        </div>
      </div>
    </div>
  );
}
