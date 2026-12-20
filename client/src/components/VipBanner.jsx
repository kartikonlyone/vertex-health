import { Crown, Sparkles } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { inr, planDuration } from '../utils';

export default function VipBanner({ config, onCheck }) {
  const { member } = useAuth();
  const { totals, setPlan, setOpen, plan } = useCart();
  const plans = config?.plans || [];
  return (
    <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-teal-700 via-brand to-emerald-600 p-5 text-white shadow-card sm:p-7">
      <div className="grid items-center gap-5 md:grid-cols-5">
        <div className="md:col-span-3">
          <span className="chip bg-white/20 text-white"><Crown size={12} className="mr-1" />VIP Savings Club</span>
          <h2 className="mt-3 text-2xl font-extrabold leading-tight sm:text-3xl">Wholesale prices on skincare, baby care & devices.</h2>
          <p className="mt-2 max-w-xl text-sm text-teal-50">Members pay up to 28% less than MRP on every order, plus free delivery from ₹{config?.member_free_delivery_min ?? 299}. Add a pass to your cart and get VIP prices on that very order.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {member ? <span className="chip bg-white px-3 py-1.5 text-xs text-brand-dark"><Sparkles size={13} className="mr-1" />You're a VIP member until {member.expiry}</span>
              : <button onClick={onCheck} className="btn bg-white/15 text-white ring-1 ring-white/40 hover:bg-white/25">Already a member? Unlock prices</button>}
          </div>
        </div>
        {!member && (
          <div className="grid gap-2 md:col-span-2">
            {plans.map((p) => (
              <button key={p.id} onClick={() => { setPlan(p.id); setOpen(true); }} className={`flex items-center justify-between rounded-2xl px-4 py-3 text-left transition hover:scale-[1.01] ${plan === p.id ? 'bg-white text-brand-dark' : 'bg-white/95 text-slate-800'}`}>
                <span><span className="flex items-center gap-1.5 text-sm font-bold">{p.name}{p.badge && <span className="rounded bg-amber-100 px-1.5 text-[10px] font-bold text-amber-800">{p.badge}</span>}</span><span className="text-[11px] text-slate-500">{planDuration(p.duration_days)} of VIP prices</span></span>
                <span className="text-xl font-extrabold text-brand-dark">{inr(p.price)}</span>
              </button>))}
            {totals.vipSaving > 0 && <p className="text-center text-xs font-semibold text-teal-50">Your current cart saves {inr(totals.vipSaving)} with VIP.</p>}
          </div>
        )}
      </div>
    </section>
  );
}
