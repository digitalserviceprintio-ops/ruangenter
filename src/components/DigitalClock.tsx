import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

function getJakartaParts(date: Date) {
  const timeFmt = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const dateFmt = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const time = timeFmt.format(date).replace(/\./g, ':');
  const day = dateFmt.format(date);
  return { time, day };
}

export function DigitalClock() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { time, day } = getJakartaParts(now);

  return (
    <div
      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[#142B46] shrink-0"
      title={`Waktu lokal Asia/Jakarta: ${day} · ${time} WIB`}
      aria-live="off"
    >
      <Clock className="w-3.5 h-3.5 text-[#16A36A] shrink-0" />
      <div className="flex items-center gap-2 leading-none">
        <span className="hidden md:inline text-[11px] font-medium text-slate-500 whitespace-nowrap">
          {day}
        </span>
        <span className="hidden md:inline text-slate-300">|</span>
        <span className="font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
          {time}
          <span className="hidden sm:inline text-[10px] font-medium text-slate-500 ml-1">WIB</span>
        </span>
      </div>
    </div>
  );
}
