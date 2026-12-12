import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

type AuthMode = 'login' | 'register' | 'reset';

export function LoginScreen() {
  const { signIn, signInWithEmail, registerWithEmail, resetPassword, authBusy } = useApp();

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      const res = await registerWithEmail(name, cleanEmail, password);
      if (!res.ok) {
        setError(res.error || 'Gagal membuat akun.');
      }
      return;
    }

    // Login mode
    if (!password) {
      setError('Masukkan password Anda.');
      return;
    }
    const res = await signInWithEmail(cleanEmail, password);
    if (!res.ok) {
      setError(res.error || 'Gagal masuk.');
    }
  };

  const inputCls =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142B46] focus:ring-1 focus:ring-[#142B46]';

  return (
    <div className="min-h-screen bg-[#F3F6FA] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-[48%] bg-[#142B46] text-white px-8 py-10 lg:px-14 lg:py-16 flex flex-col justify-between">
        <div>
          <img
            src="/assets/aistudio/Futuristic_RUANG_ENTER_Logo_febb8853.png"
            alt="Ruang Enter"
            className="h-20 sm:h-24 w-auto object-contain mix-blend-screen -ml-2"
          />
          <h1 className="mt-10 text-3xl lg:text-4xl font-semibold tracking-tight leading-tight text-balance">
            Business Control Center untuk lima unit usaha terpadu.
          </h1>
          <p className="mt-4 text-sm lg:text-base text-slate-300 leading-relaxed max-w-md">
            Seluruh transaksi operasional, inventaris, deposit rental, dan arus kas terhubung langsung ke pembukuan akuntansi berbasis akrual dalam satu database privat.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-white/10 pt-8">
          <div className="flex gap-3">
            <Layers className="w-4 h-4 text-[#16A36A] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-medium">Lima Unit Bisnis</div>
              <div className="text-xs text-slate-300 mt-0.5">
                Enter Store · Tarik Tunai · Jasa · Sewa Baju · Konter
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <BookOpen className="w-4 h-4 text-[#16A36A] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-medium">Akuntansi Akrual</div>
              <div className="text-xs text-slate-300 mt-0.5">
                Jurnal seimbang, buku besar, laba rugi &amp; neraca
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <Calculator className="w-4 h-4 text-[#16A36A] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-medium">Integrated POS</div>
              <div className="text-xs text-slate-300 mt-0.5">
                HPP Moving Weighted Average &amp; nota thermal
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <ShieldCheck className="w-4 h-4 text-[#16A36A] shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-medium">Akses Privat</div>
              <div className="text-xs text-slate-300 mt-0.5">
                Data terisolasi, verifikasi email &amp; audit log
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Auth Panel */}
      <div className="flex-1 flex items-center justify-center px-6 py-10 lg:px-16">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-7 sm:p-8">
          {/* Segmented Mode Switch */}
          {mode !== 'reset' && (
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg mb-6">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'login' ? 'bg-white text-[#142B46] shadow-xs' : 'text-slate-600 hover:text-[#142B46]'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  mode === 'register' ? 'bg-white text-[#142B46] shadow-xs' : 'text-slate-600 hover:text-[#142B46]'
                }`}
              >
                Daftar Akun
              </button>
            </div>
          )}

          <h2 className="text-xl sm:text-2xl font-semibold text-[#142B46] tracking-tight">
            {mode === 'login'
              ? 'Masuk ke Panel Kontrol'
              : mode === 'register'
              ? 'Daftar Akun Baru'
              : 'Reset Password'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            {mode === 'login'
              ? 'Gunakan email & password atau akun Google untuk membuka dashboard Ruang Enter.'
              : mode === 'register'
              ? 'Buat akun baru untuk mengelola usaha Anda dengan data privat yang terpisah.'
              : 'Masukkan email terdaftar Anda untuk menerima tautan pengaturan ulang password.'}
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}
          {info && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#16A36A] mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            {mode === 'register' && (
              <label className="block">
                <span className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap / Nama Usaha</span>
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Contoh: Budi Santoso"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  required
                />
              </label>
            )}

            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1">Alamat Email</span>
              <input
                type="email"
                autoComplete="email"
                className={inputCls}
                placeholder="nama@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            {mode !== 'reset' && (
              <label className="block">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-slate-700">Password</span>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-[11px] font-medium text-[#142B46] hover:underline cursor-pointer"
                    >
                      Lupa password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    className={`${inputCls} pr-10`}
                    placeholder={mode === 'register' ? 'Minimal 8 karakter' : 'Masukkan password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>
            )}

            {mode === 'register' && (
              <label className="block">
                <span className="block text-xs font-medium text-slate-700 mb-1">Konfirmasi Password</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className={inputCls}
                  placeholder="Ulangi password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </label>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className={`w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-medium text-white transition-colors disabled:opacity-50 cursor-pointer ${
                mode === 'register'
                  ? 'bg-[#16A36A] hover:bg-[#138c5a]'
                  : 'bg-[#142B46] hover:bg-[#1F3D61]'
              }`}
            >
              {authBusy
                ? 'Memproses...'
                : mode === 'login'
                ? 'Masuk'
                : mode === 'register'
                ? 'Daftar Sekarang'
                : 'Kirim Tautan Reset'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {mode === 'reset' ? (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="mt-4 w-full text-center text-xs font-medium text-slate-600 hover:text-[#142B46] cursor-pointer"
            >
              Kembali ke halaman Masuk
            </button>
          ) : (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                <div className="flex-1 h-px bg-slate-200" />
                <span>atau</span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              <button
                type="button"
                onClick={signIn}
                disabled={authBusy}
                className="w-full flex items-center justify-center gap-2.5 border border-slate-300 bg-white text-slate-800 py-2.5 px-4 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
              >
                Masuk / Daftar dengan Google
              </button>
            </>
          )}

          <div className="mt-7 pt-5 border-t border-slate-100 text-center text-xs text-slate-500">
            © Ruang Enter 2026 - All In One
          </div>
        </div>
      </div>
    </div>
  );
}

export function EmailVerificationScreen() {
  const { user, authBusy, checkEmailVerified, resendVerificationEmail, logout } = useApp();

  return (
    <div className="min-h-screen bg-[#F3F6FA] flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 text-center space-y-5">
        <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
          <MailCheck className="w-6 h-6 text-[#16A36A]" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-[#142B46]">Verifikasi Email Anda</h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Kami telah mengirimkan tautan verifikasi ke{' '}
            <strong className="text-[#142B46]">{user?.email}</strong>. Klik tautan tersebut (periksa juga folder spam) untuk membuka akses penuh ke database privat Anda.
          </p>
        </div>

        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            onClick={checkEmailVerified}
            disabled={authBusy}
            className="w-full py-2.5 px-4 rounded-lg bg-[#16A36A] text-white text-sm font-medium hover:bg-[#138c5a] disabled:opacity-50 cursor-pointer"
          >
            {authBusy ? 'Memeriksa...' : 'Saya Sudah Verifikasi — Lanjutkan'}
          </button>
          <button
            type="button"
            onClick={resendVerificationEmail}
            disabled={authBusy}
            className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            Kirim Ulang Email Verifikasi
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full py-2 text-xs font-medium text-slate-500 hover:text-[#142B46] cursor-pointer"
          >
            Keluar / Ganti Akun
          </button>
        </div>

        <div className="pt-4 border-t border-slate-100 text-xs text-slate-500">
          © Ruang Enter 2026 - All In One
        </div>
      </div>
    </div>
  );
}
