import { useEffect, useMemo, useRef, useState } from 'react';
import { Bike, Check, ChevronDown, ClipboardList, CreditCard, FilePenLine, MapPin, MessageCircle, PackageCheck, Phone, Printer, ReceiptText, RefreshCw, Search, Truck, X } from 'lucide-react';
import { Modal, Pager, Spinner, StatusChip, toast } from '../../components/ui';
import BillModal from '../../components/BillModal';
import CollectionCard from './CollectionCard';
import { EditBillModal, PaymentModal, PickingListModal } from './OrderModals';
import { amountDue, billLink, collected, customerWa, effQty, fmtDate, inr } from '../../utils';

const STATUSES = ['Pending', 'Packed', 'Out for Delivery', 'Delivered', 'Cancelled', 'RTO'];
const PAY_CHIP = { Paid: 'bg-emerald-100 text-emerald-700', Partial: 'bg-amber-100 text-amber-700', Pending: 'bg-slate-100 text-slate-600', Refunded: 'bg-rose-100 text-rose-700' };

const statusMsg = (o, s) => ({
  Packed: `Hi ${o.customer_name}, your Vertex Health order #${o.order_number} is packed and will go out in your ${o.delivery_slot} slot.`,
  'Out for Delivery': `Hi ${o.customer_name}, your Vertex Health order #${o.order_number} is out for delivery. Please keep ${inr(amountDue(o) || o.total_payable)} (${o.payment_mode}) ready. Thank you!`,
  Delivered: `Thank you ${o.customer_name}! Your Vertex Health order #${o.order_number} has been delivered. Rate your products in My Account & Bills.`,
  Cancelled: `Hi ${o.customer_name}, your Vertex Health order #${o.order_number} has been cancelled. Message us if you need help.`,
  RTO: `Hi ${o.customer_name}, we could not deliver order #${o.order_number}. Please message us to reschedule.`,
  Pending: `Hi ${o.customer_name}, we received your Vertex Health order #${o.order_number}. We'll confirm shortly.`,
}[s]);
const confirmMsg = (o) => [
  `Hi ${o.customer_name}, your Vertex Health order #${o.order_number} is confirmed ✅`,
  ...o.items.filter((i) => i.item_status !== 'Rejected').map((i) => `• ${i.product_name} × ${effQty(i)}`),
  `Total: ${inr(o.total_payable)} (${o.payment_mode})`, `Delivery: ${fmtDate(o.delivery_date)}, ${o.delivery_slot}`, `Bill: ${billLink(o)}`,
].join('\n');
const billMsg = (o) => [
  `Hi ${o.customer_name}, here is the updated bill for order #${o.order_number}.`,
  `Final amount: ${inr(o.total_payable)}${collected(o) > 0 ? ` (received ${inr(collected(o))})` : ''}`,
  amountDue(o) > 0 ? `Amount due: ${inr(amountDue(o))}` : null,
  `View bill${amountDue(o) > 0 ? ' & pay by UPI' : ''}: ${billLink(o)}`, 'Thank you for shopping with Vertex Health!',
].filter(Boolean).join('\n');


const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const tomorrowIST = () => new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const TABS = [['All', 'All'], ['Pending', 'New'], ['Packed', 'Packed'], ['Out for Delivery', 'On the way'], ['Delivered', 'Delivered'], ['Cancelled', 'Cancelled'], ['RTO', 'Returned']];
const shortSlot = (l) => String(l).split(' (')[0];
const dayName = (d) => (d === todayIST() ? 'Today' : d === tomorrowIST() ? 'Tomorrow' : fmtDate(d));

export default function Orders({ A }) {
  const [f, setF] = useState({ date: '', slot: 'All', status: 'All', q: '' });
  const [qText, setQText] = useState('');
  const [group, setGroup] = useState(false); const [rows, setRows] = useState(null); const [slots, setSlots] = useState([]); const [store, setStore] = useState(null);
  const [sum, setSum] = useState(null);
  const [slip, setSlip] = useState(null); const [costFor, setCostFor] = useState(null); // {o, status}
  const [editFor, setEditFor] = useState(null); const [payFor, setPayFor] = useState(null); const [pick, setPick] = useState(false);
  const [open, setOpen] = useState(null); const [sel, setSel] = useState(new Set());
  const [page, setPage] = useState(1); const [meta, setMeta] = useState({ total: 0, pages: 1 }); const [tick, setTick] = useState(0); const SIZE = 15;
  const setFilter = (v) => { setPage(1); setSel(new Set()); setF(v); };

  // debounce the search box
  useEffect(() => { const t = setTimeout(() => { if (qText.trim() !== f.q) setFilter({ ...f, q: qText.trim() }); }, 350); return () => clearTimeout(t); }, [qText]); // eslint-disable-line

  const params = (extra = {}) => { const p = new URLSearchParams(); if (f.date) p.set('date', f.date); if (f.slot !== 'All') p.set('slot', f.slot); if (f.status !== 'All') p.set('status', f.status); if (f.q) p.set('q', f.q); Object.entries(extra).forEach(([k, v]) => p.set(k, v)); return p; };
  const load = () => {
    A.get(`/orders?${params({ ...(group ? { sort: 'landmark' } : {}), page, limit: SIZE })}`).then((r) => { setRows(r.items); setMeta({ total: r.total, pages: r.pages }); if (r.page !== page) setPage(r.page); }).catch((e) => toast(e.message, 'err'));
    A.get(`/orders/summary?${params()}`).then(setSum).catch(() => {});
    setTick((x) => x + 1);
  };
  useEffect(load, [f, group, page]); // eslint-disable-line
  useEffect(() => { A.get('/slots').then(setSlots); A.get('/store-config').then(setStore); }, []); // eslint-disable-line

  const send = async (o, status, delivery_expense) => {
    try {
      const r = await A.patch(`/orders/${o.id}`, { order_status: status, delivery_expense });
      toast(r.membership_activated ? `Marked ${status}. VIP pass activated until ${r.membership_activated.expiry}` : delivery_expense !== undefined ? `Marked ${status}. Delivery cost ${inr(delivery_expense)} deducted from profit` : `Marked ${status}`); load();
    } catch (e) { toast(e.message, 'err'); }
  };
  const change = (o, status) => {
    if (status === o.order_status) return;
    if (['Out for Delivery', 'Delivered', 'RTO'].includes(status) && !(status === 'Out for Delivery')) return setCostFor({ o, status }); // ask delivery cost first
    if (status === 'Out for Delivery') return send(o, status);   // cost is asked when the order is delivered
    if (status === 'Cancelled' && !confirm(`Mark #${o.order_number} as Cancelled? Stock will be restored and this cannot be undone.`)) return;
    send(o, status);
  };
  const bulk = async (status) => {
    try { const r = await A.patch('/orders/bulk', { ids: [...sel], order_status: status }); toast(`${r.updated} order(s) marked ${status}${r.skipped ? `, ${r.skipped} skipped (not in the right step)` : ''}`); setSel(new Set()); load(); }
    catch (e) { toast(e.message, 'err'); }
  };

  const groups = useMemo(() => {
    if (!rows || !group) return null;
    const m = new Map(); rows.forEach((o) => { const k = `${o.landmark || 'No landmark'} · ${o.pincode}`; m.set(k, [...(m.get(k) || []), o]); }); return [...m.entries()];
  }, [rows, group]);

  // the one button that moves an order to its next step
  const nextStep = (o) => {
    if (o.order_status === 'Pending') return { label: 'Pack', icon: PackageCheck, run: () => send(o, 'Packed') };
    if (o.order_status === 'Packed') return { label: 'Dispatch', icon: Truck, run: () => send(o, 'Out for Delivery') };
    if (o.order_status === 'Out for Delivery') return { label: 'Delivered', icon: Check, run: () => setCostFor({ o, status: 'Delivered' }) };
    if (o.order_status === 'Delivered' && !['Paid', 'Refunded'].includes(o.payment_status)) return { label: 'Collect payment', icon: CreditCard, run: () => setPayFor(o) };
    return null;
  };
  const allOnPage = rows && rows.length > 0 && rows.every((o) => sel.has(o.id));
  const toggleAll = () => setSel(allOnPage ? new Set() : new Set(rows.map((o) => o.id)));
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const renderRow = (o) => {
    const col = collected(o); const due = amountDue(o); const changed = Math.abs(Number(o.original_total) - Number(o.total_payable)) > 0.009; const live = !['Cancelled', 'RTO'].includes(o.order_status);
    const next = nextStep(o); const isOpen = open === o.id; const NextIcon = next?.icon;
    const live_items = o.items.filter((i) => i.item_status !== 'Rejected');
    const summary = live_items.slice(0, 2).map((i) => `${i.product_name.split(' ').slice(0, 3).join(' ')} ×${effQty(i)}`).join(', ') + (live_items.length > 2 ? ` +${live_items.length - 2} more` : '');
    return (
      <div key={o.id} data-order={o.order_number} className={`overflow-hidden rounded-2xl border bg-white transition ${isOpen ? 'border-brand/40 shadow-card' : 'border-slate-100'}`}>
        <div className="flex items-start gap-3 p-3">
          <input type="checkbox" className="mt-1.5 h-4 w-4 shrink-0 accent-teal-600" checked={sel.has(o.id)} onChange={() => toggle(o.id)} aria-label={`Select ${o.order_number}`} />
          <button onClick={() => setOpen(isOpen ? null : o.id)} className="grid min-w-0 flex-1 gap-x-4 gap-y-1 text-left md:grid-cols-[1.1fr_1.5fr_1.3fr_.9fr]" aria-expanded={isOpen} aria-label={`Order ${o.order_number} details`}>
            <div>
              <div className="flex flex-wrap items-center gap-1.5"><b className="text-sm">#{o.order_number}</b><StatusChip s={o.order_status} />{o.membership_plan && <span className="chip bg-amber-100 text-amber-800">VIP</span>}</div>
              <div className="mt-0.5 text-[11px] font-semibold text-slate-500">{dayName(o.delivery_date)} · {shortSlot(o.delivery_slot)}</div>
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{o.customer_name}</div>
              <div className="flex items-start gap-1 text-xs text-slate-500"><MapPin size={12} className="mt-0.5 shrink-0" /><span className="line-clamp-1">{o.landmark ? `${o.landmark} · ` : ''}{o.delivery_address} · {o.pincode}</span></div>
            </div>
            <div className="min-w-0 text-xs text-slate-600"><div className="line-clamp-2">{summary || 'All items rejected'}</div></div>
            <div className="md:text-right">
              <div className="text-base font-extrabold">{inr(o.total_payable)}{changed && <span className="ml-1 text-[11px] font-normal text-slate-400 line-through">{inr(o.original_total)}</span>}</div>
              <span className={`chip ${PAY_CHIP[o.payment_status]}`}>{o.payment_status === 'Partial' ? `Partial · due ${inr(due)}` : o.payment_status}</span>
            </div>
          </button>
          <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center">
            {next && <button onClick={next.run} className="btn-primary !px-3 !py-1.5 text-xs"><NextIcon size={14} />{next.label}</button>}
            <button onClick={() => setOpen(isOpen ? null : o.id)} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100" aria-label={isOpen ? 'Hide details' : 'Show details'}><ChevronDown size={18} className={`transition ${isOpen ? 'rotate-180' : ''}`} /></button>
          </div>
        </div>

        {isOpen && (
          <div className="space-y-3 border-t border-slate-100 bg-slate-50/60 p-3">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <div className="mb-1 text-[11px] font-bold uppercase text-slate-400">Items</div>
                <ul className="space-y-0.5 rounded-xl bg-white p-2 text-xs">{o.items.map((i) => {
                  const rej = i.item_status === 'Rejected'; const e = effQty(i);
                  return <li key={i.id} className="flex justify-between gap-2"><span className={rej ? 'text-slate-400 line-through' : ''}>{i.product_name} × {rej ? i.qty : e}{!rej && e !== Number(i.qty) && <span className="text-slate-400"> (of {i.qty})</span>}{rej && <b className="ml-1 text-[10px] text-rose-500">REJECTED</b>}</span><span>{inr(i.unit_sold_price * e)}</span></li>;
                })}</ul>
              </div>
              <div className="space-y-1 text-xs">
                <div className="mb-1 text-[11px] font-bold uppercase text-slate-400">Customer & money</div>
                <div className="flex items-center gap-2"><Phone size={12} className="text-slate-400" /><a href={`tel:${o.customer_phone}`} className="font-semibold text-brand underline">{o.customer_phone}</a></div>
                <div className="text-slate-600">{o.delivery_address}{o.landmark ? ` · ${o.landmark}` : ''} · {o.pincode}</div>
                <div className="text-slate-500">{o.payment_mode} · {o.payment_status}{o.paid_mode ? ` (${o.paid_mode})` : ''}{o.utr ? ` · UTR ${o.utr}` : ''}</div>
                <div className="flex flex-wrap gap-x-4 gap-y-0.5 font-semibold text-slate-500" data-testid="order-money"><span>Landing cost {inr(o.total_cost)}</span><span>Collected {inr(col)}</span><span className={o.net_profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}>Net profit {inr(o.net_profit)}</span></div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select value={o.order_status} onChange={(e) => change(o, e.target.value)} className="input !w-auto !py-1.5 text-xs font-semibold" aria-label={`Status of ${o.order_number}`}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
              {live && <button onClick={() => setEditFor(o)} className="btn-outline !py-1.5 text-xs"><FilePenLine size={14} />Edit items & bill</button>}
              <button onClick={() => setPayFor(o)} className="btn-outline !py-1.5 text-xs"><CreditCard size={14} />Payment</button>
              <button onClick={() => setSlip(o)} className="btn-outline !py-1.5 text-xs"><Printer size={14} />Delivery slip</button>
              {['Out for Delivery', 'Delivered', 'RTO'].includes(o.order_status) && <button onClick={() => setCostFor({ o, status: o.order_status })} className="btn-outline !py-1.5 text-xs"><Bike size={14} />Delivery cost {inr(o.delivery_expense)}</button>}
            </div>
            <div className="flex flex-wrap gap-2">
              {['Pending', 'Packed'].includes(o.order_status) && <a href={customerWa(o.customer_phone, confirmMsg(o))} target="_blank" rel="noreferrer" className="btn !bg-[#25D366] !py-1.5 text-xs text-white"><MessageCircle size={14} />Confirm Order</a>}
              <a href={customerWa(o.customer_phone, billMsg(o))} target="_blank" rel="noreferrer" className="btn !bg-[#25D366] !py-1.5 text-xs text-white"><ReceiptText size={14} />Send Updated Bill</a>
              <a href={customerWa(o.customer_phone, statusMsg(o, o.order_status))} target="_blank" rel="noreferrer" className="btn-outline !py-1.5 text-xs"><MessageCircle size={14} />Status update</a>
            </div>
          </div>)}
      </div>
    );
  };

  const slotCounts = new Map((sum?.slots || []).map((x) => [x.label, x.count]));
  const anyFilter = f.date || f.slot !== 'All' || f.status !== 'All' || f.q;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h1 className="text-xl font-extrabold">Dispatch & Orders</h1><p className="text-sm text-slate-500">{meta.total} order{meta.total === 1 ? '' : 's'}{f.date ? ` · ${dayName(f.date)}` : ''}{f.slot !== 'All' ? ` · ${shortSlot(f.slot)}` : ''}</p></div>
        <div className="flex gap-2"><button onClick={() => setPick(true)} className="btn-primary"><ClipboardList size={15} />Picking list</button><button onClick={load} className="btn-outline" aria-label="Refresh"><RefreshCw size={15} /></button></div></div>
      <CollectionCard A={A} refreshKey={tick} />

      <div className="card space-y-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input !pl-9" placeholder="Search order number, name or phone" value={qText} onChange={(e) => setQText(e.target.value)} aria-label="Search orders" />{qText && <button onClick={() => { setQText(''); setFilter({ ...f, q: '' }); }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100" aria-label="Clear search"><X size={14} /></button>}</div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Delivery date">
            {[['Any date', ''], ['Today', todayIST()], ['Tomorrow', tomorrowIST()]].map(([l, d]) => <button key={l} onClick={() => setFilter({ ...f, date: d })} aria-pressed={f.date === d} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${f.date === d ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{l}</button>)}
            <input type="date" className="input !w-auto !py-1.5 text-xs" value={f.date} onChange={(e) => setFilter({ ...f, date: e.target.value })} aria-label="Pick a delivery date" />
          </div>
        </div>
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1" role="tablist" aria-label="Order status">
          {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={f.status === k} onClick={() => setFilter({ ...f, status: k })} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${f.status === k ? 'bg-brand text-white shadow' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-brand'}`}>{l}<span className={`rounded-full px-1.5 text-[11px] ${f.status === k ? 'bg-white/25' : 'bg-slate-100 text-slate-500'}`}>{sum?.status?.[k] ?? 0}</span></button>)}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase text-slate-400">Slot</span>
          <button onClick={() => setFilter({ ...f, slot: 'All' })} aria-pressed={f.slot === 'All'} className={`rounded-full px-3 py-1 text-xs font-semibold ${f.slot === 'All' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}>All slots</button>
          {slots.filter((s) => s.is_active || slotCounts.get(s.slot_label)).map((s) => <button key={s.id} onClick={() => setFilter({ ...f, slot: s.slot_label })} aria-pressed={f.slot === s.slot_label} className={`rounded-full px-3 py-1 text-xs font-semibold ${f.slot === s.slot_label ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}>{shortSlot(s.slot_label)} <span className="opacity-70">({slotCounts.get(s.slot_label) || 0})</span></button>)}
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={group} onChange={(e) => { setPage(1); setGroup(e.target.checked); }} className="h-4 w-4 accent-teal-600" />Group by area (route planning)</label>
          {anyFilter && <button onClick={() => { setQText(''); setFilter({ date: '', slot: 'All', status: 'All', q: '' }); }} className="btn-ghost !py-1 text-xs">Clear all</button>}
        </div>
      </div>

      {sel.size > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-2xl bg-slate-900 p-3 text-sm text-white shadow-xl" role="region" aria-label="Bulk actions">
          <b>{sel.size} selected</b>
          <button onClick={() => bulk('Packed')} className="btn !bg-white/15 !py-1.5 text-xs text-white hover:!bg-white/25"><PackageCheck size={14} />Mark Packed</button>
          <button onClick={() => bulk('Out for Delivery')} className="btn !bg-white/15 !py-1.5 text-xs text-white hover:!bg-white/25"><Truck size={14} />Mark Out for Delivery</button>
          <button onClick={() => setSel(new Set())} className="ml-auto text-xs underline">Clear selection</button>
        </div>)}

      {!rows ? <div className="py-16"><Spinner /></div> : rows.length === 0 ? <div className="card p-10 text-center text-sm text-slate-500">No orders match these filters.</div> : (
        <div className="space-y-2">
          <label className="flex items-center gap-2 px-3 text-xs font-semibold text-slate-500"><input type="checkbox" className="h-4 w-4 accent-teal-600" checked={!!allOnPage} onChange={toggleAll} aria-label="Select all orders on this page" />Select all on this page</label>
          {groups ? groups.map(([k, list]) => <div key={k} className="space-y-2"><h3 className="mt-3 flex items-center gap-2 text-sm font-bold text-brand-dark"><MapPin size={15} />{k} <span className="chip bg-brand-50">{list.length} order{list.length > 1 ? 's' : ''}</span></h3>{list.map(renderRow)}</div>) : rows.map(renderRow)}
        </div>)}
      <Pager page={page} pages={meta.pages} total={meta.total} size={SIZE} onChange={setPage} />
      {costFor && <CostModal data={costFor} onClose={() => setCostFor(null)} onSave={(v) => { send(costFor.o, costFor.status, v); setCostFor(null); }} />}
      {slip && <BillModal order={slip} mode="slip" store={store} onClose={() => setSlip(null)} />}
      {editFor && <EditBillModal A={A} order={editFor} store={store} onClose={() => setEditFor(null)} onSaved={() => { setEditFor(null); load(); }} />}
      {payFor && <PaymentModal A={A} order={payFor} store={store} onClose={() => setPayFor(null)} onSaved={() => { setPayFor(null); load(); }} />}
      {pick && <PickingListModal A={A} slots={slots} initial={{ date: f.date, slot: f.slot }} onClose={() => setPick(false)} />}
    </div>
  );
}

function CostModal({ data, onClose, onSave }) {
  const { o, status } = data; const [v, setV] = useState(String(o.delivery_expense ?? 25));
  const items = Number(o.subtotal_selling) - Number(o.discount_amount) - Number(o.total_cost) + (o.delivery_fee_waived ? 0 : Number(o.delivery_fee)) + Number(o.adjustment_amount || 0);
  const net = items - (Number(v) || 0);
  return (
    <Modal title={`Mark as ${status}`} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onSave(Number(v) || 0); }} className="space-y-3">
        <p className="text-sm text-slate-600">Order <b>#{o.order_number}</b>. Enter what this delivery cost you (rider fuel / pay / courier). It is deducted from this order's net profit.</p>
        <div><label className="label">Delivery cost ₹</label><input className="input" type="number" min="0" step="1" autoFocus value={v} onChange={(e) => setV(e.target.value)} /></div>
        <div className="rounded-xl bg-slate-50 p-3 text-sm"><div className="flex justify-between"><span>Margin before delivery cost</span><b>{inr(items)}</b></div><div className="flex justify-between"><span>Delivery cost</span><b>- {inr(Number(v) || 0)}</b></div>
          <div className={`mt-1 flex justify-between border-t pt-1 font-extrabold ${net >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}><span>Net profit of this order</span><span>{inr(net)}</span></div></div>
        {o.membership_plan && status === 'Delivered' && <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800">VIP pass “{o.membership_plan}” activates once this order is Delivered and Paid. Record the payment from the Payment button.</p>}
        <button className="btn-primary w-full">Save & mark {status}</button>
      </form>
    </Modal>
  );
}

