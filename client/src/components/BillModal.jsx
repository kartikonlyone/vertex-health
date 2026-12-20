import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { api } from '../api';
import { Modal } from './ui';
import UpiQr from './UpiQr';
import { amountDue, collected, effQty, fmtDate, inr, inr2 } from '../utils';

const PAY_COLOR = { Paid: 'text-emerald-700 bg-emerald-50', Partial: 'text-amber-700 bg-amber-50', Pending: 'text-slate-600 bg-slate-100', Refunded: 'text-rose-700 bg-rose-50' };

// mode="bill": customer receipt | mode="slip": delivery slip for the rider (admin)
export function BillSheet({ order, store, mode = 'bill' }) {
  const items = order.items || [];
  const due = amountDue(order);
  const paidAmt = collected(order);
  const savings = Number(order.subtotal_mrp) - Number(order.subtotal_selling) + Number(order.discount_amount || 0);
  const title = mode === 'slip' ? 'Delivery Slip' : 'Order Summary / Estimate Receipt';
  const changed = order.original_total && Math.abs(Number(order.original_total) - Number(order.total_payable)) > 0.009;
  return (
    <div className="print-area rounded-xl border border-slate-200 bg-white p-5 text-[13px] text-slate-800">
      <div className="flex items-start justify-between border-b border-slate-200 pb-3">
        <div>
          <div className="text-xl font-extrabold text-brand-dark">Vertex Health</div>
          <div className="text-[11px] text-slate-500">Your Daily Wellness, Skincare & Home Healthcare Store</div>
          {store?.whatsapp_number && <div className="mt-0.5 text-[11px] text-slate-500">WhatsApp: +{store.whatsapp_number}</div>}
        </div>
        <div className="text-right text-xs">
          <div className="font-bold">{title}</div>
          <div>Order #{order.order_number}</div>
          <div className="text-slate-500">{fmtDate(order.created_at)}</div>
        </div>
      </div>

      <div className="grid gap-3 py-3 sm:grid-cols-2">
        <div><div className="text-[11px] font-bold uppercase text-slate-400">Deliver to</div>
          <div className="font-semibold">{order.customer_name}</div><div>{order.customer_phone}</div>
          <div>{order.delivery_address}{order.landmark ? `, ${order.landmark}` : ''} - {order.pincode}</div></div>
        <div><div className="text-[11px] font-bold uppercase text-slate-400">Delivery & payment</div>
          <div className="font-semibold">{fmtDate(order.delivery_date)}</div><div>{order.delivery_slot}</div>
          <div>Status: {order.order_status}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">Payment: {order.payment_mode}<span className={`chip ${PAY_COLOR[order.payment_status] || ''}`}>{order.payment_status || 'Pending'}</span></div></div>
      </div>

      <table className="w-full border-collapse text-left">
        <thead><tr className="border-y border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
          <th className="px-2 py-1.5">#</th><th className="px-2 py-1.5">Item</th><th className="px-2 py-1.5 text-right">Qty</th>
          {mode === 'bill' && <th className="px-2 py-1.5 text-right">MRP</th>}<th className="px-2 py-1.5 text-right">Price</th><th className="px-2 py-1.5 text-right">Amount</th></tr></thead>
        <tbody>{items.map((i, n) => {
          const e = effQty(i); const rejected = i.item_status === 'Rejected'; const cut = e !== Number(i.qty) && !rejected;
          return (
            <tr key={n} className="border-b border-slate-100">
              <td className="px-2 py-1.5">{n + 1}</td>
              <td className="px-2 py-1.5"><span className={rejected ? 'text-slate-400 line-through' : ''}>{i.product_name}</span>{rejected && <span className="ml-1.5 rounded bg-rose-50 px-1 text-[10px] font-bold text-rose-600">NOT DELIVERED</span>}</td>
              <td className="px-2 py-1.5 text-right">{rejected ? <span className="text-slate-400 line-through">{i.qty}</span> : cut ? <span>{e} <span className="text-[10px] text-slate-400">of {i.qty}</span></span> : e}</td>
              {mode === 'bill' && <td className="px-2 py-1.5 text-right text-slate-400 line-through">{inr2(i.unit_mrp)}</td>}
              <td className="px-2 py-1.5 text-right">{inr2(i.unit_sold_price)}</td>
              <td className="px-2 py-1.5 text-right font-semibold">{inr2(i.unit_sold_price * e)}</td>
            </tr>);
        })}</tbody>
      </table>

      <div className="ml-auto mt-3 w-full max-w-xs space-y-1">
        <Row l="Items total" v={inr2(order.subtotal_selling)} />
        {order.discount_amount > 0 && <Row l={`Coupon ${order.coupon_code || ''}`} v={`- ${inr2(order.discount_amount)}`} />}
        <Row l="Delivery fee" v={order.delivery_fee_waived ? 'WAIVED' : order.delivery_fee > 0 ? inr2(order.delivery_fee) : 'FREE'} />
        {Number(order.adjustment_amount) !== 0 && <Row l="Adjustment" v={`${order.adjustment_amount > 0 ? '+' : '-'} ${inr2(Math.abs(order.adjustment_amount))}`} />}
        {order.membership_plan && <Row l={`VIP pass: ${order.membership_plan}`} v={inr2(order.membership_fee)} />}
        <div className="flex justify-between border-t border-slate-300 pt-1.5 text-base font-extrabold"><span>{mode === 'slip' ? 'Total to collect' : 'Total payable'}</span><span>{inr2(order.total_payable)}</span></div>
        {changed && <div className="text-right text-[11px] text-slate-400">Originally {inr2(order.original_total)}</div>}
        {paidAmt > 0 && <Row l={`Received (${order.paid_mode === 'Split' ? 'Cash + UPI' : order.paid_mode || ''})`} v={inr2(paidAmt)} />}
        {due > 0 && paidAmt > 0 && <div className="flex justify-between font-bold text-amber-700"><span>Balance due</span><span>{inr2(due)}</span></div>}
        {order.payment_status === 'Paid' && paidAmt - Number(order.total_payable) > 0.5 && <div className="flex justify-between font-bold text-rose-600"><span>Refund due to customer</span><span>{inr2(paidAmt - Number(order.total_payable))}</span></div>}
        {mode === 'bill' && savings > 0 && <div className="rounded-lg bg-emerald-50 px-2 py-1 text-center text-xs font-bold text-emerald-700">You saved {inr(savings)} on this order</div>}
      </div>

      {order.membership_plan && <p className="mt-3 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800">Your VIP pass ({order.membership_plan}) is activated once this order is delivered and paid.</p>}

      {store?.upi_id && due > 0 && (
        <div className="mt-4"><UpiQr upi={store.upi_id} name={store.upi_name} amount={due} order={order.order_number} size={mode === 'slip' ? 130 : 150} /></div>
      )}

      <p className="mt-4 border-t border-dashed border-slate-300 pt-2 text-[10px] leading-relaxed text-slate-400">
        This is an order summary / estimate receipt and not a GST tax invoice. Prices are inclusive of all taxes where applicable. For support, message us on WhatsApp. Thank you for shopping with Vertex Health.
      </p>
    </div>
  );
}
const Row = ({ l, v }) => <div className="flex justify-between text-slate-600"><span>{l}</span><span>{v}</span></div>;

export default function BillModal({ order: initial, onClose, mode = 'bill', store: storeProp }) {
  const [order, setOrder] = useState(initial);
  const [store, setStore] = useState(storeProp);
  // customers: fetch the freshest bill (admin may have changed items) and the UPI id through the secret bill link
  useEffect(() => {
    if (mode !== 'bill' || !initial.bill_token) return;
    api.bill(initial.order_number, initial.bill_token).then((r) => { setOrder((o) => ({ ...o, ...r.order })); setStore((s) => ({ ...s, ...r.store })); }).catch(() => {});
  }, [initial.order_number]); // eslint-disable-line
  const title = mode === 'slip' ? 'Delivery Slip' : 'Order Summary / Estimate Receipt';
  return (
    <Modal title={title} onClose={onClose} wide footer={<button onClick={() => window.print()} className="btn-primary w-full"><Printer size={16} />Print / Save as PDF</button>}>
      <BillSheet order={order} store={store} mode={mode} />
    </Modal>
  );
}
