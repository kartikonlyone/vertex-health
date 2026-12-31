import { useEffect, useMemo, useState } from 'react';

const fmt = (ms) => {
  const d = new Date(ms);
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(d);
  return p;
};

// Keeps a "server time" clock ticking on the client, so slot cutoffs are always judged on IST server time
export function useClock(config) {
  const offset = useMemo(() => (config ? Date.parse(config.server_time.iso) - Date.now() : 0), [config]);
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 15000); return () => clearInterval(t); }, []);
  const time = config ? fmt(Date.now() + offset) : '00:00:00';
  // date rolls over at midnight IST; refetching config handles the rest
  const date = config ? (time < config.server_time.time && time < '01:00:00' ? config.tomorrow : config.server_time.date) : '';
  return { time, date, tick };
}

// Build selectable slots: today's remaining + tomorrow's
export function buildSlotOptions(config, clock) {
  if (!config) return [];
  const today = clock.date || config.server_time.date;
  const rows = Array.isArray(config.delivery_options) ? config.delivery_options : [];
  return rows.map((o) => {
    const date = o.date;
    const diff = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
    const day = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
    const booked = Number(o.booked || 0);
    const max = Number(o.slot.max_orders || 0);
    const isToday = date === today;
    if (isToday && clock.time >= o.slot.cutoff_time && !o.slot.allow_today) return null;
    return { key: `${date}|${o.slot.id}`, date, day, slot: o.slot, full: !!o.full || booked >= max, left: Math.max(0, max - booked) };
  }).filter(Boolean);
}

export function countdownTo(cutoff, time) {
  const [h, m, s] = cutoff.split(':').map(Number); const [h2, m2, s2] = time.split(':').map(Number);
  const diff = (h * 3600 + m * 60 + (s || 0)) - (h2 * 3600 + m2 * 60 + (s2 || 0));
  if (diff <= 0) return null;
  const hh = Math.floor(diff / 3600), mm = Math.floor((diff % 3600) / 60);
  return hh ? `${hh}h ${mm}m` : `${mm}m`;
}
