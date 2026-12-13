import { useEffect, useState } from 'react';
import { BadgeCheck, Crown, Receipt, Search, ShoppingBag, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';

export function Logo({ light = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/icons/icon-192.png" alt="" className="h-9 w-9 rounded-xl shadow-sm" />
      <div className="leading-tight">
        <div className={`text-lg font-extrabold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>Vertex <span className={light ? 'text-teal-200' : 'text-brand'}>Health</span></div>
        <div className={`hidden text-[10px] font-medium sm:block ${light ? 'text-teal-100' : 'text-slate-500'}`}>Your Daily Wellness, Skincare & Home Healthcare Store</div>
      </div>
    </div>
  );
}

export default function Navbar({ onSearch, onMember, onAccount }) {
  const { totals, setOpen } = useCart();
  const { member } = useAuth();
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => onSearch(q.trim()), 350); return () => clearTimeout(t); }, [q]); // eslint-disable-line

  return (
    <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
        <a href="/" aria-label="Vertex Health home"><Logo /></a>
        <div className="relative mx-2 hidden flex-1 md:block">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Cetaphil, diapers, BP monitor…" className="input !rounded-full !bg-slate-50 !pl-10" />
          {q && <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"><X size={16} /></button>}
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <button onClick={onMember} className={`btn !px-3 !py-2 ${member ? 'bg-amber-50 text-amber-700 hover:bg-amber-100' : 'btn-outline'}`} title="VIP Member Check">
            {member ? <BadgeCheck size={16} /> : <Crown size={16} className="text-amber-500" />}<span className="hidden sm:inline">{member ? 'VIP Member' : 'VIP Check'}</span>
          </button>
          <button onClick={onAccount} className="btn-outline !px-3 !py-2" title="My Account & Bills"><Receipt size={16} /><span className="hidden lg:inline">My Account & Bills</span></button>
          <button onClick={() => setOpen(true)} className="btn-primary relative !px-3 !py-2" aria-label="Open cart">
            <ShoppingBag size={17} /><span className="hidden sm:inline">Cart</span>
            {totals.count > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white">{totals.count}</span>}
          </button>
        </div>
      </div>
      <div className="px-4 pb-2.5 md:hidden">
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products or brands…" className="input !rounded-full !bg-slate-50 !pl-10" />
        </div>
      </div>
    </header>
  );
}
