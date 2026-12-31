import { useEffect, useMemo, useState } from 'react';
import { Bike, CheckCircle2, ClipboardList, CreditCard, FilePenLine, MapPin, MessageCircle, Printer, ReceiptText, RefreshCw } from 'lucide-react';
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

export default function Orders({ A }) {
  const [f, setF] = useState({ date: '', slot: 'All', status: 'All', search: '' });
  const [group, setGroup] = useState(false); const [rows, setRows] = useState(null); const [slots, setSlots] = useState([]); const [store, setStore] = useState(null);
  const [slip, setSlip] = useState(null); const [costFor, setCostFor] = useState(null); // {o, status}
  const [editFor, setEditFor] = useState(null); const [payFor, setPayFor] = useState(null); const [pick, setPick] = useState(false);
  const [page, setPage] = useState(1); const [meta, setMeta] = useState({ total: 0, pages: 1 }); const [tick, setTick] = useState(0); const SIZE = 12;
  const setFilter = (v) => { setPage(1); setF(v); };

  const load = () => {
    const p = new URLSearchParams(); if (f.date) p.set('date', f.date); if (f.slot !== 'All') p.set('slot', f.slot); if (f.status !== 'All') p.set('status', f.status); if (f.search.trim()) p.set('search', f.search.trim()); if (group) p.set('sort', 'landmark'); p.set('page', page); p.set('limit', SIZE);
    A.get(`/orders?${p}`).then((r) => { setRows(r.items); setMeta({ total: r.total, pages: r.pages }); if (r.page !== page) setPage(r.page); }).catch((e) => toast(e.message, 'err'));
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
    if (['Out for Delivery', 'Delivered', 'RTO'].includes(status)) return setCostFor({ o, status }); // ask delivery cost first
    if (status === 'Cancelled' && !confirm(`Mark #${o.order_number} as Cancelled? Stock will be restored and this cannot be undone.`)) return;
    send(o, status);
  };

  const summary = useMemo(() => (rows ? `${meta.total} orders` : ''), [rows, meta]);
  const groups = useMemo(() => {
    if (!rows || !group) return null;
    const m = new Map(); rows.forEach((o) => { const k = `${o.landmark || 'No landmark'} · ${o.pincode}`; m.set(k, [...(m.get(k) || []), o]); }); return [...m.entries()];
  }, [rows, group]);

  const renderCard = (o) => {
    const col = collected(o); const due = amountDue(o); const changed = Math.abs(Number(o.original_total) - Number(o.total_payable)) > 0.009; const open = !['Cancelled', 'RTO'].includes(o.order_status);
    return (
      <div key={o.id} className="card p-4" data-order={o.order_number}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5"><b>#{o.order_number}</b><StatusChip s={o.order_status} /><span className={`chip ${PAY_CHIP[o.payment_status]}`}>{o.payment_status}{o.paid_mode ? ` · ${o.paid_mode}` : ''}</span>
              {o.membership_plan && <span className="chip bg-amber-100 text-amber-800">+VIP {o.membership_plan}</span>}</div>
            <div className="mt-0.5 text-sm font-semibold">{o.customer_name} · {o.customer_phone}</div>
            <div className="flex items-start gap-1 text-xs text-slate-500"><MapPin size={13} className="mt-0.5 shrink-0" />{o.delivery_address}{o.landmark ? ` · ${o.landmark}` : ''} · {o.pincode}</div>
            <div className="mt-1 text-xs text-slate-500">{fmtDate(o.delivery_date)} · {o.delivery_slot} · customer chose {o.payment_mode}</div>
          </div>
          <div className="text-right">
            <div className="text-lg font-extrabold">{inr(o.total_payable)}</div>
            {changed && <div className="text-[11px] text-slate-400 line-through">{inr(o.original_total)}</div>}
            {due > 0 && col > 0 && <div className="text-[11px] font-semibold text-amber-600">Balance {inr(due)}</div>}
          </div>
        </div>
        <ul className="mt-2 rounded-xl bg-slate-50 p-2 text-xs">{o.items.map((i) => {
          const rej = i.item_status === 'Rejected'; const e = effQty(i);
          return <li key={i.id} className="flex justify-between"><span className={rej ? 'text-slate-400 line-through' : ''}>{i.product_name} × {rej ? i.qty : e}{!rej && e !== Number(i.qty) && <span className="text-slate-400"> (of {i.qty})</span>}{rej && <b className="ml-1 text-[10px] text-rose-500">REJECTED</b>}{i.item_status === 'Delivered' && <CheckCircle2 size={11} className="ml-1 inline text-emerald-500" />}</span><span>{inr(i.unit_sold_price * e)}</span></li>;
        })}</ul>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] font-semibold text-slate-500" data-testid="order-money">
          <span>Landing cost {inr(o.total_cost)}</span><span>Collected {inr(col)}</span><span className={o.net_profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}>Net profit {inr(o.net_profit)}</span>{o.utr && <span>UTR {o.utr}</span>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select value={o.order_status} onChange={(e) => change(o, e.target.value)} className="input !w-auto !py-1.5 text-xs font-semibold" aria-label={`Status of ${o.order_number}`}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
          {open && <button onClick={() => setEditFor(o)} className="btn-outline !py-1.5 text-xs"><FilePenLine size={14} />Edit items & bill</button>}
          <button onClick={() => setPayFor(o)} className="btn-outline !py-1.5 text-xs"><CreditCard size={14} />Payment</button>
          <button onClick={() => setSlip(o)} className="btn-outline !py-1.5 text-xs"><Printer size={14} />Delivery slip</button>
          {['Out for Delivery', 'Delivered', 'RTO'].includes(o.order_status) && <button onClick={() => setCostFor({ o, status: o.order_status })} className="btn-outline !py-1.5 text-xs"><Bike size={14} />Delivery cost {inr(o.delivery_expense)}</button>}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {['Pending', 'Packed'].includes(o.order_status) && <a href={customerWa(o.customer_phone, confirmMsg(o))} target="_blank" rel="noreferrer" className="btn !bg-[#25D366] !py-1.5 text-xs text-white"><MessageCircle size={14} />Confirm Order</a>}
          <a href={customerWa(o.customer_phone, billMsg(o))} target="_blank" rel="noreferrer" className="btn !bg-[#25D366] !py-1.5 text-xs text-white"><ReceiptText size={14} />Send Updated Bill</a>
          <a href={customerWa(o.customer_phone, statusMsg(o, o.order_status))} target="_blank" rel="noreferrer" className="btn-outline !py-1.5 text-xs"><MessageCircle size={14} />Status update</a>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h1 className="text-xl font-extrabold">Batch Dispatch & Orders</h1><p className="text-sm text-slate-500">{summary}{f.slot !== 'All' && f.date ? ` — ${fmtDate(f.date)}, ${f.slot.split(' (')[0]}` : ''}</p></div>
        <div className="flex gap-2"><button onClick={() => setPick(true)} className="btn-primary"><ClipboardList size={15} />Picking list</button><button onClick={load} className="btn-outline"><RefreshCw size={15} />Refresh</button></div></div>
      <CollectionCard A={A} refreshKey={tick} />
      <div className="card flex flex-wrap items-end gap-3 p-3">
        <div className="min-w-56 flex-1"><label className="label">Find order / customer</label><input className="input" value={f.search} onChange={(e) => setFilter({ ...f, search: e.target.value })} placeholder="Order number, name or mobile" /></div>
        <div><label className="label">Delivery date</label><input type="date" className="input" value={f.date} onChange={(e) => setFilter({ ...f, date: e.target.value })} /></div>
        <div><label className="label">Time slot</label><select className="input" value={f.slot} onChange={(e) => setFilter({ ...f, slot: e.target.value })}><option>All</option>{slots.map((s) => <option key={s.id}>{s.slot_label}</option>)}</select></div>
        <div><label className="label">Status</label><select className="input" value={f.status} onChange={(e) => setFilter({ ...f, status: e.target.value })}><option>All</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
        <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm font-semibold"><input type="checkbox" checked={group} onChange={(e) => { setPage(1); setGroup(e.target.checked); }} className="h-4 w-4 accent-teal-600" />Group by Landmark / Area</label>
        {(f.date || f.slot !== 'All' || f.status !== 'All' || f.search) && <button onClick={() => setFilter({ date: '', slot: 'All', status: 'All', search: '' })} className="btn-ghost !py-2 text-xs">Clear</button>}
      </div>
      {!rows ? <div className="py-16"><Spinner /></div> : rows.length === 0 ? <div className="card p-10 text-center text-sm text-slate-500">No orders match these filters.</div>
        : groups ? groups.map(([k, list]) => <div key={k}><h3 className="mb-2 mt-4 flex items-center gap-2 text-sm font-bold text-brand-dark"><MapPin size={15} />{k} <span className="chip bg-brand-50">{list.length} order{list.length > 1 ? 's' : ''}</span></h3><div className="grid gap-3">{list.map(renderCard)}</div></div>)
        : <div className="grid gap-3">{rows.map(renderCard)}</div>}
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
