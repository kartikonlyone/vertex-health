import { useEffect, useState } from 'react';
import { CheckCircle2, Star, X, AlertCircle } from 'lucide-react';

/* ---------- Toasts ---------- */
const listeners = new Set();
export const toast = (message, type = 'ok') => listeners.forEach((l) => l({ id: Math.random(), message, type }));
export function Toaster() {
  const [list, setList] = useState([]);
  useEffect(() => {
    const l = (t) => { setList((c) => [...c, t]); setTimeout(() => setList((c) => c.filter((x) => x.id !== t.id)), 3200); };
    listeners.add(l); return () => listeners.delete(l);
  }, []);
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4">
      {list.map((t) => (
        <div key={t.id} className={`anim-modal pointer-events-auto flex max-w-sm items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-white shadow-lg ${t.type === 'err' ? 'bg-rose-600' : 'bg-slate-900'}`}>
          {t.type === 'err' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} className="text-emerald-400" />}{t.message}
        </div>
      ))}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ title, onClose, children, wide = false, footer }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="no-print-bg fixed inset-0 z-[70] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      <div className="no-print absolute inset-0 bg-slate-900/50 backdrop-blur-[2px] anim-fade" onClick={onClose} />
      <div className={`anim-modal relative flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
        <div className="no-print flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="no-print border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Stars({ value = 0, size = 14, count }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-flex">{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} className={n <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} />)}</span>
      {count != null && <span className="text-[11px] text-slate-500">{value ? value.toFixed(1) : 'New'}{count ? ` (${count})` : ''}</span>}
    </span>
  );
}

export function StarPicker({ value, onChange }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button type="button" key={n} onClick={() => onChange(n)} aria-label={`${n} star`}><Star size={28} className={n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'} /></button>
      ))}
    </div>
  );
}

export const Spinner = () => <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-brand border-t-transparent" />;

export const StatusChip = ({ s }) => {
  const c = { Pending: 'bg-amber-100 text-amber-700', Packed: 'bg-sky-100 text-sky-700', 'Out for Delivery': 'bg-indigo-100 text-indigo-700', Delivered: 'bg-emerald-100 text-emerald-700', Cancelled: 'bg-slate-200 text-slate-600', RTO: 'bg-rose-100 text-rose-700' }[s] || 'bg-slate-100';
  return <span className={`chip ${c}`}>{s}</span>;
};

/* ---------- Image with safe fallback (hotlink-protected / broken links) ---------- */
export function Img({ src, fallback = '/img/wellness.svg', alt = '', ...rest }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  return <img src={bad ? fallback : src} alt={alt} referrerPolicy="no-referrer" onError={() => setBad(true)} {...rest} />;
}

/* ---------- Pagination ---------- */
export function usePaged(list, size = 10, resetKey = '') {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [resetKey]);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const cur = Math.min(page, pages);
  return { items: list.slice((cur - 1) * size, cur * size), pager: { page: cur, pages, total: list.length, size, onChange: setPage } };
}

export function Pager({ page, pages, total, size, onChange }) {
  if (!pages || pages <= 1) return null;
  const set = new Set([1, pages, page, page - 1, page + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const items = []; nums.forEach((n, i) => { if (i && n - nums[i - 1] > 1) items.push('gap' + n); items.push(n); });
  const from = (page - 1) * size + 1, to = Math.min(total, page * size);
  const base = 'flex h-9 min-w-9 items-center justify-center rounded-xl px-2 text-sm font-semibold transition';
  return (
    <nav className="no-print mt-5 flex flex-col items-center gap-2" aria-label="Pagination">
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button onClick={() => onChange(page - 1)} disabled={page <= 1} className={`${base} bg-white ring-1 ring-slate-200 hover:ring-brand disabled:opacity-40`}>‹ Prev</button>
        {items.map((n) => typeof n === 'string' ? <span key={n} className="px-1 text-slate-400">…</span>
          : <button key={n} onClick={() => onChange(n)} aria-current={n === page ? 'page' : undefined} className={`${base} ${n === page ? 'bg-brand text-white shadow' : 'bg-white ring-1 ring-slate-200 hover:ring-brand'}`}>{n}</button>)}
        <button onClick={() => onChange(page + 1)} disabled={page >= pages} className={`${base} bg-white ring-1 ring-slate-200 hover:ring-brand disabled:opacity-40`}>Next ›</button>
      </div>
      {total != null && size ? <p className="text-xs text-slate-500">Showing {from}-{to} of {total}</p> : null}
    </nav>
  );
}
