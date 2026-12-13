import { useEffect, useMemo, useState } from 'react';
import { MapPin, MessageCircle, Printer, RefreshCw } from 'lucide-react';
import { Spinner, StatusChip, toast } from '../../components/ui';
import BillModal from '../../components/BillModal';
import { customerWa, fmtDate, inr } from '../../utils';

const STATUSES = ['Pending', 'Packed', 'Out for Delivery', 'Delivered', 'Cancelled', 'RTO'];
const msg = (o, s) => ({
  Packed: `Hi ${o.customer_name}, your Vertex Health order #${o.order_number} is packed and will go out in your ${o.delivery_slot} slot.`,
  'Out for Delivery': `Hi ${o.customer_name}, your Vertex Health order #${o.order_number} is out for delivery. Please keep ${inr(o.total_payable)} (${o.payment_mode}) ready. Thank you!`,
  Delivered: `Thank you ${o.customer_name}! Your Vertex Health order #${o.order_number} has been delivered. Rate your products in My Account & Bills.`,
  Cancelled: `Hi ${o.customer_name}, your Vertex Health order #${o.order_number} has been cancelled. Message us if you need help.`,
  RTO: `Hi ${o.customer_name}, we could not deliver order #${o.order_number}. Please message us to reschedule.`,
  Pending: `Hi ${o.customer_name}, we received your Vertex Health order #${o.order_number}. We'll confirm shortly.`,
}[s]);

export default function Orders({ A }) {
  const [f, setF] = useState({ date: '', slot: 'All', status: 'All' });
  const [group, setGroup] = useState(false); const [rows, setRows] = useState(null); const [slots, setSlots] = useState([]); const [store, setStore] = useState(null);
  const [slip, setSlip] = useState(null);

  const load = () => {
    const p = new URLSearchParams(); if (f.date) p.set('date', f.date); if (f.slot !== 'All') p.set('slot', f.slot); if (f.status !== 'All') p.set('status', f.status); if (group) p.set('sort', 'landmark');
    A.get(`/orders?${p}`).then(setRows).catch((e) => toast(e.message, 'err'));
  };
  useEffect(load, [f, group]); // eslint-disable-line
  useEffect(() => { A.get('/slots').then(setSlots); A.get('/store-config').then(setStore); }, []); // eslint-disable-line

  const change = async (o, status) => {
    if (['Cancelled', 'RTO'].includes(status) && !confirm(`Mark #${o.order_number} as ${status}? Stock will be restored and this cannot be undone.`)) return;
    try { await A.patch(`/orders/${o.id}`, { order_status: status }); toast(`Marked ${status}`); load(); } catch (e) { toast(e.message, 'err'); }
  };

  const summary = useMemo(() => {
    if (!rows) return '';
    const open = rows.filter((r) => ['Pending', 'Packed', 'Out for Delivery'].includes(r.order_status)).length;
    return `${rows.length} orders · ${open} to deliver`;
  }, [rows]);

  const groups = useMemo(() => {
    if (!rows || !group) return null;
    const m = new Map(); rows.forEach((o) => { const k = `${o.landmark || 'No landmark'} · ${o.pincode}`; m.set(k, [...(m.get(k) || []), o]); }); return [...m.entries()];
  }, [rows, group]);

  const Card = ({ o }) => (
    <div className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><div className="flex items-center gap-2"><b>#{o.order_number}</b><StatusChip s={o.order_status} />{o.membership_plan && <span className="chip bg-amber-100 text-amber-800">+VIP {o.membership_plan}</span>}</div>
          <div className="mt-0.5 text-sm font-semibold">{o.customer_name} · {o.customer_phone}</div>
          <div className="flex items-start gap-1 text-xs text-slate-500"><MapPin size={13} className="mt-0.5 shrink-0" />{o.delivery_address}{o.landmark ? ` · ${o.landmark}` : ''} · {o.pincode}</div>
          <div className="mt-1 text-xs text-slate-500">{fmtDate(o.delivery_date)} · {o.delivery_slot} · {o.payment_mode}</div></div>
        <div className="text-right"><div className="text-lg font-extrabold">{inr(o.total_payable)}</div><div className={`text-[11px] font-semibold ${o.net_profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>Profit {inr(o.net_profit)}</div></div>
      </div>
      <ul className="mt-2 rounded-xl bg-slate-50 p-2 text-xs">{o.items.map((i) => <li key={i.id} className="flex justify-between"><span>{i.product_name} × {i.qty}</span><span>{inr(i.unit_sold_price * i.qty)}</span></li>)}</ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select value={o.order_status} onChange={(e) => change(o, e.target.value)} className="input !w-auto !py-1.5 text-xs font-semibold">{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        <a href={customerWa(o.customer_phone, msg(o, o.order_status))} target="_blank" rel="noreferrer" className="btn !bg-[#25D366] !py-1.5 text-xs text-white"><MessageCircle size={14} />WhatsApp update</a>
        <button onClick={() => setSlip(o)} className="btn-outline !py-1.5 text-xs"><Printer size={14} />Delivery slip</button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h1 className="text-xl font-extrabold">Batch Dispatch & Orders</h1><p className="text-sm text-slate-500">{summary}{f.slot !== 'All' && f.date ? ` — ${fmtDate(f.date)}, ${f.slot.split(' (')[0]}` : ''}</p></div>
        <button onClick={load} className="btn-outline"><RefreshCw size={15} />Refresh</button></div>
      <div className="card flex flex-wrap items-end gap-3 p-3">
        <div><label className="label">Delivery date</label><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div><label className="label">Time slot</label><select className="input" value={f.slot} onChange={(e) => setF({ ...f, slot: e.target.value })}><option>All</option>{slots.map((s) => <option key={s.id}>{s.slot_label}</option>)}</select></div>
        <div><label className="label">Status</label><select className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option>All</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
        <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm font-semibold"><input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} className="h-4 w-4 accent-teal-600" />Group by Landmark / Area</label>
        {(f.date || f.slot !== 'All' || f.status !== 'All') && <button onClick={() => setF({ date: '', slot: 'All', status: 'All' })} className="btn-ghost !py-2 text-xs">Clear</button>}
      </div>
      {!rows ? <div className="py-16"><Spinner /></div> : rows.length === 0 ? <div className="card p-10 text-center text-sm text-slate-500">No orders match these filters.</div>
        : groups ? groups.map(([k, list]) => <div key={k}><h3 className="mb-2 mt-4 flex items-center gap-2 text-sm font-bold text-brand-dark"><MapPin size={15} />{k} <span className="chip bg-brand-50">{list.length} order{list.length > 1 ? 's' : ''}</span></h3><div className="grid gap-3 lg:grid-cols-2">{list.map((o) => <Card key={o.id} o={o} />)}</div></div>)
        : <div className="grid gap-3 lg:grid-cols-2">{rows.map((o) => <Card key={o.id} o={o} />)}</div>}
      {slip && <BillModal order={slip} mode="slip" store={store} onClose={() => setSlip(null)} />}
    </div>
  );
}
