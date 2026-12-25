import React from 'react';
import { formatDigitsInput, parseDigitsInput } from '../lib/format.ts';
import { LiquidGlassCard } from './LiquidGlassCard.tsx';

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      className="admin-card px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      data-glass-card=""
    >
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-[#0F2A1F] tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0 flex-wrap">{action}</div>}
    </div>
  );
}

export function Card({
  children,
  className = '',
  interactive = false,
}: {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  return (
    <div
      data-glass-card=""
      className={`admin-card ${interactive ? 'transition-transform duration-150 hover:-translate-y-0.5' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  tone = 'default',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'emerald' | 'amber' | 'red';
}) {
  const valColor =
    tone === 'emerald'
      ? 'text-[#0D9A3D]'
      : tone === 'amber'
      ? 'text-amber-700'
      : tone === 'red'
      ? 'text-red-600'
      : 'text-[#0F2A1F]';
  return (
    <Card interactive className="p-4 sm:p-5">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1.5 text-lg sm:text-xl font-semibold font-mono tabular-nums tracking-tight ${valColor}`}>
        {value}
      </div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </Card>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center">
      <div className="text-sm font-semibold text-[#142B46]">{title}</div>
      <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-700 mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-500 mt-1">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#142B46] focus:ring-1 focus:ring-[#142B46]';

export function MoneyInput({
  value,
  onValueChange,
  placeholder,
  className = inputCls,
  required,
  disabled,
  id,
  name,
}: {
  value: string | number;
  onValueChange: (digits: string) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  name?: string;
}) {
  const displayValue = formatDigitsInput(value);
  const formattedPlaceholder =
    placeholder !== undefined && /^\d+$/.test(placeholder)
      ? formatDigitsInput(placeholder)
      : placeholder;

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      className={`${className} font-mono tabular-nums`}
      value={displayValue}
      placeholder={formattedPlaceholder}
      required={required}
      disabled={disabled}
      onChange={(e) => onValueChange(parseDigitsInput(e.target.value))}
    />
  );
}

export const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#142B46] px-4 py-2 text-sm font-medium text-white hover:bg-[#1F3D61] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer';

export const btnEmerald =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#16A36A] px-4 py-2 text-sm font-medium text-white hover:bg-[#138c5a] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer';

export const btnSecondary =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-white/75 bg-white/65 px-4 py-2 text-sm font-medium text-[#0c233a] hover:bg-white/88 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer';

export const btnDanger =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer';

export function StatusText({
  text,
  tone = 'slate',
}: {
  text: string;
  tone?: 'emerald' | 'amber' | 'red' | 'navy' | 'slate';
}) {
  const cls =
    tone === 'emerald'
      ? 'text-[#16A36A]'
      : tone === 'amber'
      ? 'text-amber-700'
      : tone === 'red'
      ? 'text-red-700'
      : tone === 'navy'
      ? 'text-[#142B46]'
      : 'text-slate-600';
  return <span className={`text-xs font-semibold ${cls}`}>{text}</span>;
}
