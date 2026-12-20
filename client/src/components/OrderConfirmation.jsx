import { useState } from 'react';
import { CheckCircle2, MessageCircle, Printer } from 'lucide-react';
import BillModal from './BillModal';
import { billLink, fmtDate, inr, orderWhatsAppText, waLink } from '../utils';

export default function OrderConfirmation({ order, config, onClose }) {
  const [bill, setBill] = useState(false);
  return (
    <div className="flex-1 overflow-y-auto p-5 text-center">
      <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600"><CheckCircle2 size={36} /></div>
      <h3 className="text-xl font-extrabold">Thank you, {order.customer_name.split(' ')[0]}!</h3>
      <p className="mt-1 text-sm text-slate-600">Your order <b>#{order.order_number}</b> is confirmed.</p>
      <div className="card mt-4 space-y-2 p-4 text-left text-sm">
        <div className="flex justify-between"><span className="text-slate-500">Delivery</span><b>{fmtDate(order.delivery_date)}</b></div>
        <div className="flex justify-between"><span className="text-slate-500">Time slot</span><b className="text-right">{order.delivery_slot}</b></div>
        <div className="flex justify-between"><span className="text-slate-500">Pay on delivery ({order.payment_mode})</span><b>{inr(order.total_payable)}</b></div>
        {order.membership && <div className="rounded-xl bg-amber-50 p-2 text-xs font-semibold text-amber-800">👑 {order.membership.plan} ({order.membership.days} days) is added. VIP prices are applied to this order, and the pass activates once the order is delivered and paid.</div>}
      </div>
      <div className="mt-4 grid gap-2">
        <button onClick={() => setBill(true)} className="btn-outline"><Printer size={16} />Download / Print Order Slip</button>
        <a href={waLink(config?.whatsapp_number || '', orderWhatsAppText(order))} target="_blank" rel="noreferrer" className="btn bg-[#25D366] text-white hover:brightness-95"><MessageCircle size={16} />Send Order on WhatsApp</a>
        <button onClick={onClose} className="btn-primary">Continue shopping</button>
      </div>
      <p className="mt-3 text-[11px] text-slate-500">Tip: send the order on WhatsApp so our team can confirm it faster. Track all your orders anytime in "My Account & Bills".</p>
      {bill && <BillModal order={order} store={config} onClose={() => setBill(false)} />}
    </div>
  );
}
