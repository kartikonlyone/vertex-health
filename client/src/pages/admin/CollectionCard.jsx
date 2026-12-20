import { useEffect, useState } from 'react';
import { Banknote, Clock3, QrCode } from 'lucide-react';
import { inr } from '../../utils';

// Today's collection summary: Total Cash Collected | Total UPI Collected | Pending COD
export default function CollectionCard({ A, refreshKey = 0 }) {
  const [d, setD] = useState(null);
  useEffect(() => { A.get('/collections').then(setD).catch(() => {}); }, [refreshKey]); // eslint-disable-line
  const tiles = [
    { icon: Banknote, label: 'Total Cash Collected', value: d?.cash, tone: 'text-emerald-700 bg-emerald-50', sub: 'received today' },
    { icon: QrCode, label: 'Total UPI Collected', value: d?.upi, tone: 'text-sky-700 bg-sky-50', sub: 'received today' },
    { icon: Clock3, label: 'Pending COD', value: d?.pending_cod, tone: 'text-amber-700 bg-amber-50', sub: d ? `${inr(d.pending_total)} to collect in ${d.pending_orders} order${d.pending_orders === 1 ? '' : 's'}` : '' },
  ];
  return (
    <section className="card p-3" aria-label="Today's collection summary">
      <div className="mb-2 flex items-center justify-between px-1"><h2 className="text-sm font-bold">Today's collection</h2>{d && <span className="text-xs text-slate-500">Total received: <b className="text-slate-800">{inr(d.total)}</b></span>}</div>
      <div className="grid gap-2 sm:grid-cols-3">
        {tiles.map(({ icon: I, label, value, tone, sub }) => (
          <div key={label} className={`rounded-xl p-3 ${tone}`}><div className="flex items-center gap-1.5 text-[11px] font-bold uppercase opacity-80"><I size={14} />{label}</div><div className="mt-0.5 text-2xl font-extrabold" data-testid={label}>{d ? inr(value) : '…'}</div><div className="text-[11px] opacity-80">{sub}</div></div>))}
      </div>
    </section>
  );
}
