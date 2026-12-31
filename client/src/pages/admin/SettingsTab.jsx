import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Pager, Spinner, toast, usePaged } from '../../components/ui';
import { fmtDate, hhmm, inr } from '../../utils';

const Section = ({ title, children, action }) => <section className="card p-4"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-bold">{title}</h2>{action}</div>{children}</section>;

export default function SettingsTab({ A }) {
  return (
    <div className="space-y-5"><h1 className="text-xl font-extrabold">Delivery Slots, Marketing & Store Settings</h1>
      <div className="grid gap-5 xl:grid-cols-2"><StoreSettings A={A} /><div className="space-y-5"><PlansManager A={A} /><Slots A={A} /></div><Coupons A={A} /><Expenses A={A} /></div></div>
  );
}

function StoreSettings({ A }) {
  const [s, setS] = useState(null);
  useEffect(() => { A.get('/store-config').then((r) => setS({ ...r, serviceable_pincodes: r.serviceable_pincodes.join(', ') })); }, []); // eslint-disable-line
  if (!s) return <Section title="Store settings"><Spinner /></Section>;
  const set = (k) => (e) => setS({ ...s, [k]: e.target.value });
  const save = async () => { try { await A.put('/store-config', { ...s, serviceable_pincodes: s.serviceable_pincodes }); toast('Store settings saved'); } catch (e) { toast(e.message, 'err'); } };
  const STATUS = [['Open', 'Open', 'bg-emerald-600'], ['NextSlot', 'Next Slot only', 'bg-amber-500'], ['Closed', 'Temporarily Closed', 'bg-rose-600']];
  return (
    <Section title="Store settings">
      <div className="space-y-3">
        <div>
          <label className="label">Store status (shown on the checkout screen)</label>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-bold" role="group" aria-label="Store status">
            {STATUS.map(([k, l, c]) => <button key={k} type="button" onClick={() => setS({ ...s, store_status: k })} aria-pressed={s.store_status === k} className={`rounded-lg px-1 py-2 transition ${s.store_status === k ? `${c} text-white shadow` : 'text-slate-600 hover:bg-white'}`}>{l}</button>)}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">{s.store_status === 'Closed' ? 'Customers can browse but cannot place orders.' : s.store_status === 'NextSlot' ? 'Customers can only choose the next available delivery slot.' : 'Orders are accepted for every open slot.'}</p>
          {s.store_status !== 'Open' && <input className="input mt-2" placeholder="Message shown to customers (optional)" value={s.status_message || ''} onChange={set('status_message')} maxLength={200} />}
        </div>
        <div><label className="label">Announcement bar text</label><input className="input" value={s.announcement_text || ''} onChange={set('announcement_text')} /></div>
        <div><label className="label">Serviceable pincodes (comma separated)</label><textarea className="input" rows={2} value={s.serviceable_pincodes} onChange={set('serviceable_pincodes')} /></div>
        <div><label className="label">WhatsApp number (with country code, e.g. 919876543210)</label><input className="input" value={s.whatsapp_number} onChange={set('whatsapp_number')} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Your UPI ID (for bill QR codes)</label><input className="input" value={s.upi_id || ''} onChange={set('upi_id')} placeholder="yourname@bank" autoCapitalize="none" /></div>
          <div><label className="label">Payee name on QR</label><input className="input" value={s.upi_name || ''} onChange={set('upi_name')} placeholder="Vertex Health" /></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[['delivery_fee', 'Delivery fee ₹'], ['free_delivery_min', 'Free delivery above ₹'], ['member_free_delivery_min', 'VIP free delivery above ₹'], ['min_order_value', 'Minimum order value ₹ (0 = none)'], ['delivery_cost_per_order', 'Your delivery cost / order ₹']].map(([k, l]) => <div key={k}><label className="label">{l}</label><input type="number" min="0" className="input" value={s[k]} onChange={set(k)} /></div>)}</div>
        <button onClick={save} className="btn-primary w-full">Save settings</button>
      </div>
    </Section>
  );
}

/* ---------- VIP membership plans (editable) ---------- */
function PlansManager({ A }) {
  const [rows, setRows] = useState(null); const E = { name: '', price: '', duration_days: '', badge: '', is_active: true, sort_order: 0 }; const [n, setN] = useState(E);
  const load = () => A.get('/plans').then((r) => setRows(r.map((p) => ({ ...p, price: String(p.price), duration_days: String(p.duration_days), badge: p.badge || '', is_active: !!p.is_active }))));
  useEffect(() => { load(); }, []); // eslint-disable-line
  const edit = (id, patch) => setRows((rs) => rs.map((p) => (p.id === id ? { ...p, ...patch, dirty: true } : p)));
  const save = async (p) => { try { await A.post('/plans', { ...p, price: Number(p.price), duration_days: Number(p.duration_days) }); toast('Plan saved. New orders use the new price.'); load(); } catch (e) { toast(e.message, 'err'); } };
  const del = async (p) => { if (!confirm(`Delete "${p.name}"?`)) return; const r = await A.del(`/plans/${p.id}`); toast(r.message || 'Plan deleted'); load(); };
  const add = async (e) => { e.preventDefault(); try { await A.post('/plans', { ...n, price: Number(n.price), duration_days: Number(n.duration_days), sort_order: (rows?.length || 0) + 1 }); setN(E); toast('Plan added'); load(); } catch (er) { toast(er.message, 'err'); } };
  return (
    <Section title="VIP membership plans">
      <p className="mb-3 text-xs text-slate-500">Price changes apply only to new orders. Orders already placed keep the price and duration they were bought at.</p>
      {!rows ? <Spinner /> : <ul className="mb-4 space-y-2.5">{rows.map((p) => (
        <li key={p.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-12">
            <div className="col-span-2 sm:col-span-5"><label className="label">Plan name</label><input className="input" value={p.name} maxLength={40} onChange={(e) => edit(p.id, { name: e.target.value })} aria-label={`Name of plan ${p.id}`} /></div>
            <div className="sm:col-span-2"><label className="label">Price ₹</label><input className="input" type="number" min="0" value={p.price} onChange={(e) => edit(p.id, { price: e.target.value })} aria-label={`Price of plan ${p.id}`} /></div>
            <div className="sm:col-span-2"><label className="label">Days</label><input className="input" type="number" min="1" value={p.duration_days} onChange={(e) => edit(p.id, { duration_days: e.target.value })} aria-label={`Days of plan ${p.id}`} /></div>
            <div className="col-span-2 sm:col-span-3"><label className="label">Badge / label</label><input className="input" value={p.badge} maxLength={30} placeholder="Best Value" onChange={(e) => edit(p.id, { badge: e.target.value })} aria-label={`Badge of plan ${p.id}`} /></div>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <button onClick={() => edit(p.id, { is_active: !p.is_active })} role="switch" aria-checked={p.is_active} className="flex items-center gap-2 text-xs font-semibold"><span className={`relative h-5 w-9 rounded-full transition ${p.is_active ? 'bg-brand' : 'bg-slate-300'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${p.is_active ? 'left-[18px]' : 'left-0.5'}`} /></span>{p.is_active ? 'Active' : 'Hidden'}</button>
            <div className="flex gap-1.5"><button onClick={() => save(p)} disabled={!p.dirty} className="btn-primary !px-3 !py-1.5 text-xs">Save</button><button onClick={() => del(p)} className="btn-ghost !p-2 text-rose-600" aria-label="Delete plan"><Trash2 size={14} /></button></div>
          </div>
        </li>))}</ul>}
      <form onSubmit={add} className="grid grid-cols-2 gap-2 sm:grid-cols-12">
        <input className="input col-span-2 sm:col-span-4" required placeholder="New plan name" value={n.name} maxLength={40} onChange={(e) => setN({ ...n, name: e.target.value })} />
        <input className="input sm:col-span-2" type="number" min="0" required placeholder="Price ₹" value={n.price} onChange={(e) => setN({ ...n, price: e.target.value })} />
        <input className="input sm:col-span-2" type="number" min="1" required placeholder="Days" value={n.duration_days} onChange={(e) => setN({ ...n, duration_days: e.target.value })} />
        <input className="input sm:col-span-2" placeholder="Badge" value={n.badge} maxLength={30} onChange={(e) => setN({ ...n, badge: e.target.value })} />
        <button className="btn-primary col-span-2 sm:col-span-2"><Plus size={15} />Add</button>
      </form>
    </Section>
  );
}

function Slots({ A }) {
  const empty = () => ({ id: null, slot_label: '', cutoff_time: '09:30', max_orders: 30, available_date: '', allow_today: false, is_active: true });
  const [rows, setRows] = useState(null); const [n, setN] = useState(empty); const [editing, setEditing] = useState(false); const [busy, setBusy] = useState(false);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const maxDate = new Date(Date.parse(`${today}T00:00:00Z`) + 30 * 86400000).toISOString().slice(0, 10);
  const load = () => A.get('/slots').then(setRows).catch((e) => toast(e.message, 'err'));
  useEffect(() => { load(); }, []); // eslint-disable-line
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      await A.post('/slots', { ...n, available_date: n.available_date || null, max_orders: Number(n.max_orders) });
      toast(n.id ? 'Delivery slot updated' : 'Delivery slot added'); setN(empty()); setEditing(false); load();
    } catch (er) { toast(er.message, 'err'); } finally { setBusy(false); }
  };
  const edit = (s) => { setN({ id: s.id, slot_label: s.slot_label, cutoff_time: String(s.cutoff_time).slice(0, 5), max_orders: s.max_orders, available_date: s.available_date || '', allow_today: !!s.allow_today, is_active: !!s.is_active }); setEditing(true); };
  const toggle = async (s) => { try { await A.post('/slots', { ...s, cutoff_time: String(s.cutoff_time).slice(0, 5), is_active: !s.is_active }); load(); } catch (e) { toast(e.message, 'err'); } };
  const closeToday = async (s) => { try { await A.patch(`/slots/${s.id}/close-today`, { closed: s.closed_date !== today }); toast(s.closed_date === today ? 'Slot reopened for today' : 'Slot closed for today'); load(); } catch (e) { toast(e.message, 'err'); } };
  const del = async (s) => { if (!confirm('Delete this slot? Existing orders will be kept safe.')) return; try { const r = await A.del(`/slots/${s.id}`); toast(r.message || 'Slot deleted'); load(); } catch (e) { toast(e.message, 'err'); } };
  return (
    <Section title="Delivery slots" action={!editing && <button onClick={() => { setN(empty()); setEditing(true); }} className="btn-primary !px-3 !py-2 text-xs"><Plus size={14} />Add slot</button>}>
      <p className="mb-3 text-xs text-slate-500">Create recurring slots or a slot for a specific date. You can publish a same-day slot even after its usual cutoff when you intentionally enable the override.</p>
      {!rows ? <Spinner /> : <ul className="mb-3 space-y-2">{rows.map((s) => <li key={s.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><div className="font-semibold">{s.slot_label}</div><div className="text-xs text-slate-500">Cutoff {hhmm(s.cutoff_time)} · max {s.max_orders}/day{s.available_date ? ` · ${s.available_date === today ? 'Today only' : `Date: ${fmtDate(s.available_date)}`}` : ' · Recurring'}</div>
          <div className="mt-1 flex flex-wrap gap-2 text-[11px]"><span className="rounded-full bg-white px-2 py-1">Today: {s.booked_today || 0}/{s.max_orders}</span><span className="rounded-full bg-white px-2 py-1">Tomorrow: {s.booked_tomorrow || 0}/{s.max_orders}</span>{s.allow_today && <span className="rounded-full bg-amber-100 px-2 py-1 text-amber-800">Same-day override</span>}</div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5"><button onClick={() => toggle(s)} className={`chip ${s.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>{s.is_active ? 'Active' : 'Paused'}</button>
          <button onClick={() => closeToday(s)} className={`chip ${s.closed_date === today ? 'bg-rose-100 text-rose-700' : 'bg-white text-slate-600'}`}>{s.closed_date === today ? 'Reopen today' : 'Close today'}</button>
          <button onClick={() => edit(s)} className="rounded-lg p-2 text-slate-600 hover:bg-white" aria-label="Edit slot">Edit</button><button onClick={() => del(s)} className="rounded-lg p-2 text-rose-600 hover:bg-white" aria-label="Delete slot"><Trash2 size={15} /></button>
        </div></div></li>)}</ul>}
      {editing && <form onSubmit={save} className="space-y-2 rounded-xl border border-brand/20 bg-brand-50/40 p-3">
        <div className="flex items-center justify-between"><b className="text-sm">{n.id ? 'Edit delivery slot' : 'Create delivery slot'}</b><button type="button" onClick={() => { setEditing(false); setN(empty()); }} className="text-xs text-slate-500 underline">Cancel</button></div>
        <input className="input" required maxLength={100} placeholder="e.g. Evening (6 PM - 9 PM)" value={n.slot_label} onChange={(e) => setN({ ...n, slot_label: e.target.value })} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3"><div><label className="label">Order cutoff</label><input type="time" className="input" required value={n.cutoff_time} onChange={(e) => setN({ ...n, cutoff_time: e.target.value })} /></div><div><label className="label">Max orders / day</label><input type="number" min="1" max="500" className="input" required value={n.max_orders} onChange={(e) => setN({ ...n, max_orders: e.target.value })} /></div><div><label className="label">Available date</label><input type="date" min={today} max={maxDate} className="input" value={n.available_date} onChange={(e) => setN({ ...n, available_date: e.target.value })} /><p className="mt-1 text-[10px] text-slate-500">Blank = recurring</p></div></div>
        <label className="flex items-start gap-2 rounded-lg bg-white p-2 text-xs"><input type="checkbox" className="mt-0.5" checked={n.allow_today} onChange={(e) => setN({ ...n, allow_today: e.target.checked })} /><span><b>Allow orders today even if cutoff has passed</b><span className="block text-slate-500">Use only when you can still fulfil this delivery slot today.</span></span></label>
        <button disabled={busy || !n.slot_label.trim()} className="btn-primary w-full">{busy ? 'Saving…' : n.id ? 'Save changes' : 'Add delivery slot'}</button>
      </form>}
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
