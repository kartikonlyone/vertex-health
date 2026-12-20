import { useEffect, useMemo, useState } from 'react';
import { Check, ClipboardList, Copy, Minus, Plus, Printer, X } from 'lucide-react';
import { Modal, Spinner, toast } from '../../components/ui';
import UpiQr from '../../components/UpiQr';
import { amountDue, collected, effQty, inr, inr2 } from '../../utils';

/* ================= Edit items & bill (accept / reject, qty, price, adjustment, waive fee) ================= */
export function EditBillModal({ A, order, store, onClose, onSaved }) {
  const [lines, setLines] = useState(() => order.items.map((i) => ({ id: i.id, name: i.product_name, qty: Number(i.qty), item_status: i.item_status, delivered_qty: Number(i.delivered_qty), price: String(i.unit_sold_price), cost: String(i.unit_cost_price), mrp: String(i.unit_mrp) })));
  const [adj, setAdj] = useState(String(Number(order.adjustment_amount) || 0));
  const [waive, setWaive] = useState(!!order.delivery_fee_waived);
  const [catalog, setCatalog] = useState(false); const [busy, setBusy] = useState(false);
  const patch = (id, p) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...p } : l)));
  const accepted = order.order_status === 'Delivered' ? 'Delivered' : 'Pending';

  const t = useMemo(() => {
    const e = (l) => (l.item_status === 'Rejected' ? 0 : Number(l.delivered_qty));
    const sell = lines.reduce((s, l) => s + e(l) * (Number(l.price) || 0), 0);
    const cost = lines.reduce((s, l) => s + e(l) * (Number(l.cost) || 0), 0);
    let discount = Number(order.discount_amount);
    if (order.coupon_code && order.coupon_type) discount = order.coupon_type === 'PERCENT' ? (sell * Number(order.coupon_value)) / 100 : Number(order.coupon_value);
    discount = Math.min(Math.round(discount * 100) / 100, sell);
    const fee = waive ? 0 : Number(order.delivery_fee); const a = Number(adj) || 0;
    const total = sell - discount + fee + Number(order.membership_fee) + a;
    const profit = sell - discount - cost + fee - Number(order.delivery_expense) + a;
    return { sell, cost, discount, fee, total, profit, allRejected: lines.every((l) => l.item_status === 'Rejected') };
  }, [lines, adj, waive, order]);
  const due = Math.max(0, Math.round((t.total - collected(order)) * 100) / 100);

  const save = async () => {
    if (t.total < 0) return toast('The bill cannot be negative', 'err');
    setBusy(true);
    try {
      await A.patch(`/orders/${order.id}/items`, {
        apply_catalog: catalog, adjustment_amount: Number(adj) || 0, waive_delivery_fee: waive,
        items: lines.map((l) => ({ id: l.id, item_status: l.item_status, delivered_qty: l.delivered_qty, unit_sold_price: Number(l.price), unit_cost_price: Number(l.cost), unit_mrp: Number(l.mrp) })),
      });
      toast('Bill updated'); onSaved();
    } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Edit items & bill · #${order.order_number}`} onClose={onClose} wide footer={<div className="flex gap-2"><button onClick={onClose} className="btn-outline flex-1">Cancel</button><button onClick={save} disabled={busy} className="btn-primary flex-1">{busy ? 'Saving…' : 'Save bill'}</button></div>}>
      <p className="mb-3 text-xs text-slate-500">Reject items the customer refuses, change delivered quantity, fix price or landing cost, add a ± adjustment (change / round-off) or waive the delivery fee. Stock, bill, profit and the UPI QR update automatically.</p>
      <div className="overflow-x-auto rounded-xl border border-slate-100">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase text-slate-500"><tr><th className="p-2">Item</th><th className="p-2">Accept / Reject</th><th className="p-2">Qty</th><th className="p-2">Price ₹</th><th className="p-2">Landing cost ₹</th><th className="p-2">MRP ₹</th><th className="p-2 text-right">Line</th></tr></thead>
          <tbody>{lines.map((l) => {
            const rej = l.item_status === 'Rejected'; const q = rej ? 0 : l.delivered_qty;
            return (
              <tr key={l.id} className={`border-t border-slate-50 ${rej ? 'bg-rose-50/40' : ''}`}>
                <td className="p-2"><div className={`max-w-[200px] font-semibold ${rej ? 'text-slate-400 line-through' : ''}`}>{l.name}</div><div className="text-[11px] text-slate-400">Ordered {l.qty} · {rej ? 'Rejected' : l.item_status}</div></td>
                <td className="p-2"><div className="flex gap-1">
                  <button onClick={() => patch(l.id, { item_status: accepted })} aria-label={`Accept ${l.name}`} aria-pressed={!rej} className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold ${!rej ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}><Check size={13} />Accept</button>
                  <button onClick={() => patch(l.id, { item_status: 'Rejected' })} aria-label={`Reject ${l.name}`} aria-pressed={rej} className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold ${rej ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600'}`}><X size={13} />Reject</button></div></td>
                <td className="p-2"><div className="flex items-center gap-1">
                  <button disabled={rej || l.delivered_qty <= 0} onClick={() => patch(l.id, { delivered_qty: l.delivered_qty - 1 })} className="rounded-lg bg-slate-100 p-1.5 disabled:opacity-40" aria-label="Decrease quantity"><Minus size={13} /></button>
                  <span className="w-6 text-center font-bold">{q}</span>
                  <button disabled={rej || l.delivered_qty >= l.qty} onClick={() => patch(l.id, { delivered_qty: l.delivered_qty + 1 })} className="rounded-lg bg-slate-100 p-1.5 disabled:opacity-40" aria-label="Increase quantity"><Plus size={13} /></button></div></td>
                <td className="p-2"><input className="input !w-20 !px-2 !py-1.5" type="number" min="0" step="0.01" inputMode="decimal" value={l.price} onChange={(e) => patch(l.id, { price: e.target.value })} aria-label={`Price of ${l.name}`} /></td>
                <td className="p-2"><input className="input !w-20 !px-2 !py-1.5" type="number" min="0" step="0.01" inputMode="decimal" value={l.cost} onChange={(e) => patch(l.id, { cost: e.target.value })} aria-label={`Landing cost of ${l.name}`} /></td>
                <td className="p-2"><input className="input !w-20 !px-2 !py-1.5" type="number" min="0" step="0.01" inputMode="decimal" value={l.mrp} onChange={(e) => patch(l.id, { mrp: e.target.value })} aria-label={`MRP of ${l.name}`} /></td>
                <td className="p-2 text-right font-semibold">{inr2(q * (Number(l.price) || 0))}</td>
              </tr>);
          })}</tbody>
        </table>
      </div>
      <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" className="h-4 w-4 accent-teal-600" checked={catalog} onChange={(e) => setCatalog(e.target.checked)} />Distributor batch change: also update landing cost and MRP in the product catalogue</label>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <div><label className="label">Manual adjustment ₹ (use − for change / round-off discount)</label><input className="input" type="number" step="0.01" inputMode="decimal" value={adj} onChange={(e) => setAdj(e.target.value)} placeholder="e.g. -5" /></div>
          <label className="flex cursor-pointer items-center justify-between rounded-xl bg-slate-50 p-3 text-sm font-semibold">Waive delivery fee ({inr(order.delivery_fee)})<input type="checkbox" className="h-5 w-5 accent-teal-600" checked={waive} onChange={(e) => setWaive(e.target.checked)} /></label>
          {t.allRejected && <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800">All items are rejected. If nothing is being delivered, mark the order as Cancelled instead.</p>}
        </div>
        <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-sm" data-testid="bill-preview">
          <R l="Items total" v={inr2(t.sell)} />{t.discount > 0 && <R l={`Coupon ${order.coupon_code || ''}`} v={`- ${inr2(t.discount)}`} />}
          <R l="Delivery fee" v={waive ? 'WAIVED' : inr2(t.fee)} />{Number(adj) !== 0 && <R l="Adjustment" v={`${Number(adj) > 0 ? '+' : '-'} ${inr2(Math.abs(Number(adj)))}`} />}{Number(order.membership_fee) > 0 && <R l="VIP pass" v={inr2(order.membership_fee)} />}
          <div className="flex justify-between border-t border-slate-300 pt-1 text-base font-extrabold"><span>Final payable</span><span data-testid="final-total">{inr2(t.total)}</span></div>
          <R l="Landing cost (delivered items)" v={inr2(t.cost)} />
          <div className={`flex justify-between font-bold ${t.profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}><span>Net profit</span><span>{inr2(t.profit)}</span></div>
        </div>
      </div>
      {store?.upi_id && due > 0 && <div className="mt-3"><UpiQr upi={store.upi_id} name={store.upi_name} amount={due} order={order.order_number} size={120} /></div>}
    </Modal>
  );
}
const R = ({ l, v }) => <div className="flex justify-between text-slate-600"><span>{l}</span><span>{v}</span></div>;

/* ================= Payment: mode, status, split, UTR ================= */
export function PaymentModal({ A, order, store, onClose, onSaved }) {
  const total = Number(order.total_payable);
  const [mode, setMode] = useState(order.paid_mode || (order.payment_mode === 'UPI on Delivery' ? 'UPI' : 'Cash'));
  const [status, setStatus] = useState(order.payment_status || 'Pending');
  const [cash, setCash] = useState(String(Number(order.cash_amount) || ''));
  const [upi, setUpi] = useState(String(Number(order.upi_amount) || ''));
  const [utr, setUtr] = useState(order.utr || ''); const [busy, setBusy] = useState(false);
  const got = (mode !== 'UPI' ? Number(cash) || 0 : 0) + (mode !== 'Cash' ? Number(upi) || 0 : 0);
  const balance = Math.max(0, Math.round((total - (status === 'Pending' ? 0 : got)) * 100) / 100);

  const markPaid = (m = mode) => { setMode(m); setStatus('Paid'); if (m === 'Cash') { setCash(String(total)); setUpi('0'); } if (m === 'UPI') { setUpi(String(total)); setCash('0'); } };
  const save = async () => {
    setBusy(true);
    try {
      const body = { payment_status: status, paid_mode: mode, utr, cash_amount: mode === 'UPI' ? 0 : Number(cash) || 0, upi_amount: mode === 'Cash' ? 0 : Number(upi) || 0 };
      const r = await A.patch(`/orders/${order.id}/payment`, body);
      toast(r.membership_activated ? `Payment saved. VIP pass activated until ${r.membership_activated.expiry}` : 'Payment saved'); onSaved();
    } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Payment · #${order.order_number}`} onClose={onClose} footer={<button onClick={save} disabled={busy} className="btn-primary w-full">{busy ? 'Saving…' : 'Save payment'}</button>}>
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 text-sm"><div className="flex justify-between"><span>Bill total</span><b data-testid="pay-total">{inr2(total)}</b></div><div className="flex justify-between text-slate-600"><span>Customer chose</span><span>{order.payment_mode}</span></div></div>
        <div><label className="label">Payment mode</label>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-semibold" role="group">{[['Cash', 'Cash'], ['UPI', 'UPI (QR)'], ['Split', 'Split (Cash + UPI)']].map(([k, l]) => <button key={k} onClick={() => setMode(k)} aria-pressed={mode === k} className={`rounded-lg px-1 py-2 text-xs ${mode === k ? 'bg-white shadow' : 'text-slate-500'}`}>{l}</button>)}</div></div>
        <div><label className="label">Payment status</label>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold" role="group">{['Pending', 'Paid', 'Partial', 'Refunded'].map((k) => <button key={k} onClick={() => setStatus(k)} aria-pressed={status === k} className={`rounded-lg py-2 ${status === k ? 'bg-white shadow' : 'text-slate-500'}`}>{k}</button>)}</div></div>
        {status !== 'Pending' && status !== 'Refunded' && (
          <div className="grid grid-cols-2 gap-3">
            {mode !== 'UPI' && <div><label className="label">Cash received ₹</label><input className="input" type="number" min="0" step="0.01" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} /></div>}
            {mode !== 'Cash' && <div><label className="label">UPI received ₹</label><input className="input" type="number" min="0" step="0.01" inputMode="decimal" value={upi} onChange={(e) => setUpi(e.target.value)} /></div>}
          </div>)}
        {mode === 'Split' && status !== 'Pending' && <button onClick={() => setUpi(String(Math.max(0, Math.round((total - (Number(cash) || 0)) * 100) / 100)))} className="btn-outline !py-1.5 text-xs">Rest of the bill in UPI</button>}
        <div><label className="label">UPI UTR / reference (optional, last 4 digits is fine)</label><input className="input" value={utr} onChange={(e) => setUtr(e.target.value)} maxLength={40} placeholder="e.g. 4821" /></div>
        <div className="flex flex-wrap gap-2"><button onClick={() => markPaid('Cash')} className="btn-outline !py-1.5 text-xs">Fully paid in cash</button><button onClick={() => markPaid('UPI')} className="btn-outline !py-1.5 text-xs">Fully paid by UPI</button></div>
        {store?.upi_id && balance > 0 && status !== 'Refunded' && <UpiQr upi={store.upi_id} name={store.upi_name} amount={balance} order={order.order_number} size={130} />}
        {!store?.upi_id && <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800">Add your UPI ID in Store settings to show a payment QR on bills.</p>}
        {order.membership_plan && <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800">This order includes the VIP pass “{order.membership_plan}”. It becomes active when the order is Delivered and Paid.</p>}
      </div>
    </Modal>
  );
}

/* ================= Picking list for a slot ================= */
export function PickingListModal({ A, slots, initial, onClose }) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const tomorrow = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const [date, setDate] = useState(initial.date || today); const [slot, setSlot] = useState(initial.slot || 'All'); const [d, setD] = useState(null);
  useEffect(() => { setD(null); A.get(`/picking-list?date=${date}&slot=${encodeURIComponent(slot)}`).then(setD).catch((e) => toast(e.message, 'err')); }, [date, slot]); // eslint-disable-line
  const text = d ? `Picking list · ${date} · ${slot === 'All' ? 'All slots' : slot}\n` + d.items.map((i) => `${i.product_name} × ${i.qty}`).join('\n') : '';
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast('List copied'); } catch { toast('Could not copy', 'err'); } };
  return (
    <Modal title="Batch picking list" onClose={onClose} wide footer={<div className="flex gap-2"><button onClick={copy} className="btn-outline flex-1"><Copy size={15} />Copy list</button><button onClick={() => window.print()} className="btn-primary flex-1"><Printer size={15} />Print</button></div>}>
      <div className="no-print mb-3 flex flex-wrap items-end gap-3">
        <div><label className="label">Delivery date</label><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div className="flex gap-1.5 pb-0.5"><button onClick={() => setDate(today)} className="btn-outline !py-2 text-xs">Today</button><button onClick={() => setDate(tomorrow)} className="btn-outline !py-2 text-xs">Tomorrow</button></div>
        <div><label className="label">Time slot</label><select className="input" value={slot} onChange={(e) => setSlot(e.target.value)}><option>All</option>{slots.map((s) => <option key={s.id}>{s.slot_label}</option>)}</select></div>
      </div>
      <div className="print-area">
        <div className="mb-2 flex items-center gap-2 text-sm font-bold"><ClipboardList size={16} className="text-brand" />Pending & packed orders: {slot === 'All' ? 'all slots' : slot} · {date}</div>
        {!d ? <Spinner /> : d.items.length === 0 ? <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">No pending orders for this selection.</p> : (
          <>
            <table className="w-full text-left text-sm"><thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><tr><th className="p-2">Item</th><th className="p-2 text-right">Qty to pack</th><th className="p-2 text-right">In orders</th><th className="p-2 text-right">Stock left</th></tr></thead>
              <tbody>{d.items.map((i) => <tr key={`${i.product_id}-${i.product_name}`} className="border-b border-slate-100"><td className="p-2 font-semibold">{i.product_name}{i.batch && <span className="ml-1 text-[11px] font-normal text-slate-400">Batch {i.batch}</span>}</td><td className="p-2 text-right text-lg font-extrabold">{i.qty}</td><td className="p-2 text-right text-slate-500">{i.orders}</td><td className={`p-2 text-right ${i.stock_left != null && i.stock_left < 3 ? 'font-bold text-rose-600' : 'text-slate-500'}`}>{i.stock_left ?? '-'}</td></tr>)}</tbody></table>
            <p className="mt-3 text-sm font-bold" data-testid="picking-totals">{d.orders} order{d.orders === 1 ? '' : 's'} · {d.units} unit{d.units === 1 ? '' : 's'} in total</p>
          </>)}
      </div>
    </Modal>
  );
}
