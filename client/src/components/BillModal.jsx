import { Printer } from 'lucide-react';
import { Modal } from './ui';
import { fmtDate, inr, inr2 } from '../utils';

// mode="bill": customer receipt | mode="slip": delivery slip for the rider (admin)
export default function BillModal({ order, onClose, mode = 'bill', store }) {
  const items = order.items || [];
  const savings = Number(order.subtotal_mrp) - Number(order.subtotal_selling) + Number(order.discount_amount || 0);
  const title = mode === 'slip' ? 'Delivery Slip' : 'Order Summary / Estimate Receipt';
  return (
    <Modal title={title} onClose={onClose} wide footer={<button onClick={() => window.print()} className="btn-primary w-full"><Printer size={16} />Print / Save as PDF</button>}>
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
          <div><div className="text-[11px] font-bold uppercase text-slate-400">Delivery</div>
            <div className="font-semibold">{fmtDate(order.delivery_date)}</div><div>{order.delivery_slot}</div>
            <div>Payment: {order.payment_mode}</div><div>Status: {order.order_status}</div></div>
        </div>

        <table className="w-full border-collapse text-left">
          <thead><tr className="border-y border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
            <th className="px-2 py-1.5">#</th><th className="px-2 py-1.5">Item</th><th className="px-2 py-1.5 text-right">Qty</th>
            {mode === 'bill' && <th className="px-2 py-1.5 text-right">MRP</th>}<th className="px-2 py-1.5 text-right">Price</th><th className="px-2 py-1.5 text-right">Amount</th></tr></thead>
          <tbody>{items.map((i, n) => (
            <tr key={n} className="border-b border-slate-100"><td className="px-2 py-1.5">{n + 1}</td><td className="px-2 py-1.5">{i.product_name}</td><td className="px-2 py-1.5 text-right">{i.qty}</td>
              {mode === 'bill' && <td className="px-2 py-1.5 text-right text-slate-400 line-through">{inr2(i.unit_mrp)}</td>}
              <td className="px-2 py-1.5 text-right">{inr2(i.unit_sold_price)}</td><td className="px-2 py-1.5 text-right font-semibold">{inr2(i.unit_sold_price * i.qty)}</td></tr>))}
          </tbody>
        </table>

        <div className="ml-auto mt-3 w-full max-w-xs space-y-1">
          <Row l="Items total" v={inr2(order.subtotal_selling)} />
          {order.discount_amount > 0 && <Row l={`Coupon ${order.coupon_code || ''}`} v={`- ${inr2(order.discount_amount)}`} />}
          <Row l="Delivery fee" v={order.delivery_fee > 0 ? inr2(order.delivery_fee) : 'FREE'} />
          {order.membership_plan && <Row l={`VIP ${order.membership_plan} Pass`} v={inr2(order.membership_fee)} />}
          <div className="flex justify-between border-t border-slate-300 pt-1.5 text-base font-extrabold"><span>{mode === 'slip' ? `Collect (${order.payment_mode})` : 'Total payable'}</span><span>{inr2(order.total_payable)}</span></div>
          {mode === 'bill' && savings > 0 && <div className="rounded-lg bg-emerald-50 px-2 py-1 text-center text-xs font-bold text-emerald-700">You saved {inr(savings)} on this order</div>}
        </div>

        <p className="mt-4 border-t border-dashed border-slate-300 pt-2 text-[10px] leading-relaxed text-slate-400">
          This is an order summary / estimate receipt and not a GST tax invoice. Prices are inclusive of all taxes where applicable. For support, message us on WhatsApp. Thank you for shopping with Vertex Health.
        </p>
      </div>
    </Modal>
  );
}
const Row = ({ l, v }) => <div className="flex justify-between text-slate-600"><span>{l}</span><span>{v}</span></div>;
