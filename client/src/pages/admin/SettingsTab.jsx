import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Pager, Spinner, toast, usePaged } from '../../components/ui';
import { fmtDate, hhmm, inr } from '../../utils';

const Section = ({ title, children, action }) => <section className="card p-4"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold">{title}</h2>{action}</div>{children}</section>;

export default function SettingsTab({ A }) {
  return (
    <div className="space-y-5"><h1 className="text-xl font-extrabold">Delivery Slots, Marketing & Store Settings</h1>
      <div className="grid gap-5 xl:grid-cols-2"><StoreSettings A={A} /><Slots A={A} /><Coupons A={A} /><Expenses A={A} /></div></div>
  );
}

function StoreSettings({ A }) {
  const [s, setS] = useState(null);
  useEffect(() => { A.get('/store-config').then((r) => setS({ ...r, serviceable_pincodes: r.serviceable_pincodes.join(', ') })); }, []); // eslint-disable-line
  if (!s) return <Section title="Store settings"><Spinner /></Section>;
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value });
  const save = async () => { try { await A.put('/store-config', { ...s, serviceable_pincodes: s.serviceable_pincodes }); toast('Store settings saved'); } catch (e) { toast(e.message, 'err'); } };
  return (
    <Section title="Store settings">
      <div className="space-y-3">
        <label className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm font-semibold">Store is {s.is_store_open ? <span className="text-emerald-600">OPEN</span> : <span className="text-rose-600">CLOSED</span>}
          <button onClick={() => setS({ ...s, is_store_open: !s.is_store_open })} className={`relative h-6 w-11 rounded-full transition ${s.is_store_open ? 'bg-brand' : 'bg-slate-300'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${s.is_store_open ? 'left-[22px]' : 'left-0.5'}`} /></button></label>
        <div><label className="label">Announcement bar text</label><input className="input" value={s.announcement_text || ''} onChange={set('announcement_text')} /></div>
        <div><label className="label">Serviceable pincodes (comma separated)</label><textarea className="input" rows={2} value={s.serviceable_pincodes} onChange={set('serviceable_pincodes')} /></div>
        <div><label className="label">WhatsApp number (with country code, e.g. 919876543210)</label><input className="input" value={s.whatsapp_number} onChange={set('whatsapp_number')} /></div>
        <div className="grid grid-cols-2 gap-3">
          {[['delivery_fee', 'Delivery fee ₹'], ['free_delivery_min', 'Free delivery above ₹'], ['member_free_delivery_min', 'VIP free delivery above ₹'], ['delivery_cost_per_order', 'Your delivery cost / order ₹']].map(([k, l]) => <div key={k}><label className="label">{l}</label><input type="number" min="0" className="input" value={s[k]} onChange={set(k)} /></div>)}</div>
        <button onClick={save} className="btn-primary w-full">Save settings</button>
      </div>
    </Section>
  );
}

function Slots({ A }) {
  const [rows, setRows] = useState(null); const [n, setN] = useState({ slot_label: '', cutoff_time: '09:30', max_orders: 30 });
  const load = () => A.get('/slots').then(setRows); useEffect(() => { load(); }, []); // eslint-disable-line
  const add = async (e) => { e.preventDefault(); try { await A.post('/slots', n); setN({ slot_label: '', cutoff_time: '09:30', max_orders: 30 }); load(); } catch (er) { toast(er.message, 'err'); } };
  const tog = async (s) => { await A.post('/slots', { ...s, cutoff_time: s.cutoff_time, is_active: !s.is_active }); load(); };
  const del = async (s) => { if (confirm('Delete this slot?')) { await A.del(`/slots/${s.id}`); load(); } };
  return (
    <Section title="Delivery slots">
      {!rows ? <Spinner /> : <ul className="mb-3 space-y-2">{rows.map((s) => <li key={s.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm"><div><div className="font-semibold">{s.slot_label}</div><div className="text-xs text-slate-500">Cutoff {hhmm(s.cutoff_time)} · max {s.max_orders} orders</div></div>
        <div className="flex items-center gap-2"><button onClick={() => tog(s)} className={`chip ${s.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>{s.is_active ? 'Active' : 'Paused'}</button><button onClick={() => del(s)} className="text-rose-600"><Trash2 size={15} /></button></div></li>)}</ul>}
      <form onSubmit={add} className="grid grid-cols-6 gap-2"><input className="input col-span-6 sm:col-span-3" required placeholder="Evening (6:00 PM - 9:00 PM)" value={n.slot_label} onChange={(e) => setN({ ...n, slot_label: e.target.value })} />
        <input type="time" className="input col-span-3 sm:col-span-1" required value={n.cutoff_time} onChange={(e) => setN({ ...n, cutoff_time: e.target.value })} /><input type="number" min="1" className="input col-span-2 sm:col-span-1" value={n.max_orders} onChange={(e) => setN({ ...n, max_orders: e.target.value })} /><button className="btn-primary col-span-1 !px-2"><Plus size={16} /></button></form>
      <p className="mt-1 text-[11px] text-slate-500">Label · cutoff time · max orders per day</p>
    </Section>
  );
}

function Coupons({ A }) {
  const [rows, setRows] = useState(null); const E = { code: '', discount_type: 'FLAT', discount_value: '', min_order_amount: '', expiry_date: '' }; const [n, setN] = useState(E);
  const load = () => A.get('/coupons').then(setRows); useEffect(() => { load(); }, []); // eslint-disable-line
  const add = async (e) => { e.preventDefault(); try { await A.post('/coupons', n); setN(E); load(); toast('Coupon created'); } catch (er) { toast(er.message, 'err'); } };
  return (
    <Section title="Promo codes">
      {!rows ? <Spinner /> : <ul className="mb-3 space-y-2">{rows.map((c) => <li key={c.id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm"><div><b>{c.code}</b> <span className="text-slate-600">{c.discount_type === 'FLAT' ? inr(c.discount_value) : `${c.discount_value}%`} off</span><div className="text-xs text-slate-500">Min {inr(c.min_order_amount)}{c.expiry_date ? ` · till ${fmtDate(c.expiry_date)}` : ''}</div></div>
        <div className="flex items-center gap-2"><button onClick={async () => { await A.patch(`/coupons/${c.id}`, { is_active: !c.is_active }); load(); }} className={`chip ${c.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>{c.is_active ? 'Active' : 'Off'}</button><button onClick={async () => { if (confirm('Delete coupon?')) { await A.del(`/coupons/${c.id}`); load(); } }} className="text-rose-600"><Trash2 size={15} /></button></div></li>)}</ul>}
      <form onSubmit={add} className="grid grid-cols-2 gap-2 sm:grid-cols-6"><input className="input uppercase sm:col-span-2" required placeholder="CODE" value={n.code} onChange={(e) => setN({ ...n, code: e.target.value.toUpperCase() })} />
        <select className="input sm:col-span-1" value={n.discount_type} onChange={(e) => setN({ ...n, discount_type: e.target.value })}><option value="FLAT">₹ Flat</option><option value="PERCENT">% Off</option></select>
        <input type="number" min="1" required className="input sm:col-span-1" placeholder="Value" value={n.discount_value} onChange={(e) => setN({ ...n, discount_value: e.target.value })} />
        <input type="number" min="0" className="input sm:col-span-2" placeholder="Min order ₹" value={n.min_order_amount} onChange={(e) => setN({ ...n, min_order_amount: e.target.value })} />
        <input type="date" className="input col-span-1 sm:col-span-3" value={n.expiry_date} onChange={(e) => setN({ ...n, expiry_date: e.target.value })} /><button className="btn-primary col-span-1 sm:col-span-3"><Plus size={16} />Add coupon</button></form>
    </Section>
  );
}

function Expenses({ A }) {
  const [rows, setRows] = useState(null); const E = { title: '', category: 'Packaging', amount: '', expense_date: new Date().toISOString().slice(0, 10) }; const [n, setN] = useState(E);
  const load = () => A.get('/expenses').then(setRows); useEffect(() => { load(); }, []); // eslint-disable-line
  const pg = usePaged(rows || [], 8, rows?.length);
  const add = async (e) => { e.preventDefault(); try { await A.post('/expenses', n); setN(E); load(); } catch (er) { toast(er.message, 'err'); } };
  return (
    <Section title="Operational expenses">
      <form onSubmit={add} className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-6"><input className="input col-span-2 sm:col-span-2" required placeholder="What was it for?" value={n.title} onChange={(e) => setN({ ...n, title: e.target.value })} />
        <select className="input sm:col-span-1" value={n.category} onChange={(e) => setN({ ...n, category: e.target.value })}>{['Delivery', 'Packaging', 'Marketing', 'Misc'].map((c) => <option key={c}>{c}</option>)}</select>
        <input type="number" min="1" required className="input sm:col-span-1" placeholder="₹" value={n.amount} onChange={(e) => setN({ ...n, amount: e.target.value })} /><input type="date" className="input sm:col-span-1" value={n.expense_date} onChange={(e) => setN({ ...n, expense_date: e.target.value })} /><button className="btn-primary sm:col-span-1"><Plus size={16} /></button></form>
      {!rows ? <Spinner /> : <ul className="space-y-1.5">{pg.items.map((x) => <li key={x.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm"><div><span className="font-semibold">{x.title}</span> <span className="chip bg-white text-slate-500">{x.category}</span><div className="text-[11px] text-slate-500">{fmtDate(x.expense_date)}</div></div><div className="flex items-center gap-3"><b>{inr(x.amount)}</b><button onClick={async () => { await A.del(`/expenses/${x.id}`); load(); }} className="text-rose-600"><Trash2 size={14} /></button></div></li>)}</ul>}
      <Pager {...pg.pager} />
      <p className="mt-2 text-[11px] text-slate-500">"Delivery" expenses are not subtracted again in P&L because the per-order delivery cost is already included in each order's profit.</p>
    </Section>
  );
}
