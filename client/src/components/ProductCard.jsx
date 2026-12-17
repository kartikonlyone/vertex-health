import { Bell, Crown, Minus, Plus } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { Img, Stars } from './ui';
import { imgSrc, inr, pctOff } from '../utils';

export default function ProductCard({ p, onOpen, onNotify }) {
  const { qtyOf, add, setQty, memberPricing } = useCart();
  const qty = qtyOf(p.id);
  const out = p.stock_qty === 0;
  const off = pctOff(p.mrp, p.selling_price);
  const low = !out && p.stock_qty < 5;
  return (
    <article className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
      <button onClick={() => onOpen(p)} className="relative block aspect-square overflow-hidden bg-slate-50" aria-label={`View ${p.name}`}>
        <Img src={imgSrc(p)} alt={p.name} loading="lazy" className={`h-full w-full object-cover transition duration-300 group-hover:scale-105 ${out ? 'opacity-50 grayscale' : ''}`} />
        {off > 0 && !out && <span className="chip absolute left-2 top-2 bg-emerald-600 text-white shadow">{off}% OFF</span>}
        {low && <span className="chip absolute right-2 top-2 bg-amber-100 text-amber-700">Only {p.stock_qty} left</span>}
        {out && <span className="absolute inset-0 flex items-center justify-center"><span className="chip bg-slate-800 px-3 py-1 text-xs text-white">Out of stock</span></span>}
      </button>
      <div className="flex flex-1 flex-col p-3">
        <span className="chip mb-1.5 w-fit bg-brand-50 text-brand-dark">{p.brand}</span>
        <button onClick={() => onOpen(p)} className="line-clamp-2 min-h-[2.5rem] text-left text-[13px] font-semibold leading-snug text-slate-800 hover:text-brand">{p.name}</button>
        <div className="mt-1"><Stars value={p.avg_rating} count={p.review_count} size={12} /></div>
        <div className="mt-2 flex items-baseline gap-1.5">
          <span className={`text-base font-extrabold ${memberPricing ? 'text-slate-400 line-through !text-sm !font-semibold' : 'text-slate-900'}`}>{inr(p.selling_price)}</span>
          <span className="text-xs text-slate-400 line-through">{inr(p.mrp)}</span>
        </div>
        <div className={`mt-1 flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold ${memberPricing ? 'bg-amber-100 text-amber-800' : 'bg-amber-50 text-amber-700'}`}>
          <Crown size={13} />{inr(p.member_price)} <span className="font-medium">{memberPricing ? 'your VIP price' : 'VIP price'}</span>
        </div>
        <div className="mt-3 flex-1" />
        {out ? (
          <button onClick={() => onNotify(p)} className="btn-outline w-full !py-2"><Bell size={15} />Notify Me</button>
        ) : qty === 0 ? (
          <button onClick={() => add(p)} className="btn-primary w-full !py-2"><Plus size={15} />Add</button>
        ) : (
          <div className="flex items-center justify-between rounded-xl bg-brand-50 p-1">
            <button onClick={() => setQty(p.id, qty - 1)} className="rounded-lg bg-white p-2 text-brand shadow-sm" aria-label="Decrease"><Minus size={15} /></button>
            <span className="text-sm font-bold text-brand-dark">{qty}</span>
            <button onClick={() => setQty(p.id, qty + 1)} disabled={qty >= Math.min(10, p.stock_qty)} className="rounded-lg bg-white p-2 text-brand shadow-sm disabled:opacity-40" aria-label="Increase"><Plus size={15} /></button>
          </div>
        )}
      </div>
    </article>
  );
}
