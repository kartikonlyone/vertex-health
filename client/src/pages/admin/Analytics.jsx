import { useEffect, useState } from 'react';
import { AlertTriangle, Crown, IndianRupee, PackageCheck, Receipt, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Spinner, toast } from '../../components/ui';
import CollectionCard from './CollectionCard';
import { fmtDate, inr } from '../../utils';

const RANGES = [['today', 'Today'], ['7d', '7 days'], ['30d', '30 days'], ['all', 'All time']];

export default function Analytics({ A }) {
  const [range, setRange] = useState('7d'); const [d, setD] = useState(null);
  useEffect(() => { setD(null); A.get(`/analytics?range=${range}`).then(setD).catch((e) => toast(e.message, 'err')); }, [range]); // eslint-disable-line
  const profit = d?.net_profit >= 0;
  return (
    <div className="space-y-5">
      <CollectionCard A={A} />
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-extrabold">Analytics & P&L</h1>
        <div className="flex gap-1 rounded-full bg-white p-1 shadow-card">{RANGES.map(([k, l]) => <button key={k} onClick={() => setRange(k)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${range === k ? 'bg-brand text-white' : 'text-slate-600'}`}>{l}</button>)}</div></div>
      {!d ? <div className="py-20"><Spinner /></div> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <Kpi icon={IndianRupee} label="Total Sales (GMV)" value={inr(d.gmv)} sub={`${d.orders_count} orders`} />
            <Kpi icon={PackageCheck} label="Product Profit" value={inr(d.product_profit)} sub="Delivered orders" />
            <Kpi icon={Crown} label="Membership Revenue" value={inr(d.membership_revenue)} />
            <Kpi icon={Receipt} label="Operating Expenses" value={inr(d.expenses)} sub={`+ RTO loss ${inr(d.rto_loss)}`} />
            <Kpi icon={profit ? TrendingUp : TrendingDown} label={profit ? 'Net Profit' : 'Net Loss'} value={inr(d.net_profit)} tone={profit ? 'good' : 'bad'} />
            <Kpi icon={Wallet} label="Active Members" value={d.active_members} sub={`${d.open_orders} open orders`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="card p-4 lg:col-span-2">
              <h3 className="mb-3 text-sm font-bold">Sales & profit trend</h3>
              <div className="h-64"><ResponsiveContainer><AreaChart data={d.chart}>
                <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#0D9488" stopOpacity={0.35} /><stop offset="95%" stopColor="#0D9488" stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} fontSize={11} /><YAxis fontSize={11} tickFormatter={(v) => `₹${v}`} width={52} />
                <Tooltip formatter={(v) => inr(v)} /><Legend />
                <Area type="monotone" dataKey="sales" name="Sales" stroke="#0D9488" fill="url(#s)" strokeWidth={2} />
                <Area type="monotone" dataKey="profit" name="Profit" stroke="#059669" fill="none" strokeWidth={2} strokeDasharray="4 3" />
              </AreaChart></ResponsiveContainer></div>
            </div>
            <div className="card p-4">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold"><AlertTriangle size={16} className="text-amber-500" />Expiring within 60 days <span className="chip bg-amber-100 text-amber-700">{d.expiring_soon_count}</span></h3>
              {d.expiring_products.length === 0 ? <p className="text-sm text-slate-500">Nothing is close to expiry. 🎉</p> : (
                <ul className="space-y-2">{d.expiring_products.map((p) => <li key={p.id} className="rounded-xl bg-amber-50 p-2.5 text-sm"><div className="line-clamp-1 font-semibold">{p.name}</div><div className="text-xs text-slate-600">Exp {fmtDate(p.expiry_date)} · Batch {p.batch_no || '-'} · {p.stock_qty} in stock</div></li>)}</ul>)}
              {d.low_stock_count > 0 && <p className="mt-3 rounded-xl bg-rose-50 p-2.5 text-xs font-semibold text-rose-700">{d.low_stock_count} product(s) have stock below 5.</p>}
            </div>
          </div>

          <div className="card p-4">
            <h3 className="mb-3 text-sm font-bold">Daily profit</h3>
            <div className="h-48"><ResponsiveContainer><BarChart data={d.chart}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} fontSize={11} /><YAxis fontSize={11} width={52} /><Tooltip formatter={(v) => inr(v)} /><Bar dataKey="profit" name="Profit" fill="#059669" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
          </div>
          <p className="text-xs text-slate-500">Net P&L = Delivered-order profit + membership revenue − logged expenses (excluding "Delivery" category, already counted per order) − RTO delivery losses. Order profit = items margin − coupon + delivery fee collected − delivery cost.</p>
        </>)}
    </div>
  );
}

function Kpi({ icon: I, label, value, sub, tone }) {
  const t = tone === 'good' ? 'bg-emerald-600 text-white' : tone === 'bad' ? 'bg-rose-600 text-white' : 'bg-white';
  return (
    <div className={`card p-4 ${t}`}><div className={`mb-2 inline-flex rounded-lg p-1.5 ${tone ? 'bg-white/20' : 'bg-brand-50 text-brand'}`}><I size={16} /></div>
      <div className={`text-[11px] font-semibold ${tone ? 'text-white/80' : 'text-slate-500'}`}>{label}</div><div className="text-xl font-extrabold">{value}</div>{sub && <div className={`text-[11px] ${tone ? 'text-white/80' : 'text-slate-400'}`}>{sub}</div>}</div>
  );
}
