import { useEffect, useMemo, useState } from 'react';
import { Crown, MessageCircle, Search, UserPlus } from 'lucide-react';
import { Modal, Pager, Spinner, toast, usePaged } from '../../components/ui';
import { customerWa, fmtDate, inr } from '../../utils';

export default function Members({ A }) {
  const [rows, setRows] = useState(null); const [q, setQ] = useState(''); const [f, setF] = useState('all'); const [add, setAdd] = useState(null);
  const [plans, setPlans] = useState([]);
  const load = () => A.get('/members').then(setRows);
  useEffect(() => { load(); A.get('/plans').then(setPlans); }, []); // eslint-disable-line
  const list = useMemo(() => (rows || []).filter((u) => `${u.name} ${u.phone}`.toLowerCase().includes(q.toLowerCase()) && (f === 'all' || (f === 'active' && u.active) || (f === 'expiring' && u.active && u.days_left <= 7) || (f === 'lapsed' && u.is_member && !u.active) || (f === 'none' && !u.is_member))), [rows, q, f]);
  const pg = usePaged(list, 15, q + f);
  const expiring = (rows || []).filter((u) => u.active && u.days_left <= 7);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-extrabold">Members & CRM</h1><button onClick={() => setAdd({ phone: '', name: '', plan_id: '', amount_paid: '' })} className="btn-primary"><UserPlus size={16} />Activate / extend plan</button></div>
      {expiring.length > 0 && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm"><b className="text-amber-800">{expiring.length} membership(s) expiring within 7 days:</b> {expiring.map((u) => `${u.name} (${u.days_left}d)`).join(', ')}</div>}
      <div className="flex flex-wrap gap-2"><div className="relative min-w-[220px] flex-1"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input !pl-10" placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {[['all', 'All'], ['active', 'Active VIP'], ['expiring', 'Expiring ≤7d'], ['lapsed', 'Lapsed'], ['none', 'Non-members']].map(([k, l]) => <button key={k} onClick={() => setF(k)} className={`rounded-full px-3.5 py-2 text-xs font-semibold ${f === k ? 'bg-brand text-white' : 'bg-white ring-1 ring-slate-200'}`}>{l}</button>)}</div>
      {!rows ? <div className="py-16"><Spinner /></div> : (
        <div className="card overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-[11px] uppercase text-slate-500"><tr><th className="p-3">Customer</th><th className="p-3">Plan</th><th className="p-3">Expiry</th><th className="p-3 text-right">Orders</th><th className="p-3 text-right">Lifetime value</th><th className="p-3" /></tr></thead>
          <tbody>{pg.items.map((u) => (
            <tr key={u.id} className="border-b border-slate-50"><td className="p-3"><div className="font-semibold">{u.name}</div><div className="text-xs text-slate-500">{u.phone}{u.pincode ? ` · ${u.pincode}` : ''}</div></td>
              <td className="p-3">{u.active ? <span className="chip bg-amber-100 text-amber-800"><Crown size={11} className="mr-1" />{u.membership_plan}</span> : u.is_member ? <span className="chip bg-slate-200 text-slate-600">Lapsed</span> : <span className="text-xs text-slate-400">-</span>}</td>
              <td className="p-3 text-xs">{u.membership_expiry ? fmtDate(u.membership_expiry) : '-'}{u.active && u.days_left <= 7 && <span className="chip ml-1 bg-rose-100 text-rose-700">{u.days_left}d left</span>}</td>
              <td className="p-3 text-right">{u.delivered_orders}</td><td className="p-3 text-right font-semibold">{inr(u.lifetime_value)}</td>
              <td className="p-3"><div className="flex gap-1.5"><a href={customerWa(u.phone, u.active ? `Hi ${u.name}, your Vertex Health VIP plan expires on ${fmtDate(u.membership_expiry)}. Renew your VIP pass to keep member prices!` : `Hi ${u.name}, join Vertex Health VIP and save on every order!`)} target="_blank" rel="noreferrer" className="btn !bg-[#25D366] !px-2.5 !py-1.5 text-xs text-white"><MessageCircle size={14} /></a>
                <button onClick={() => setAdd({ phone: u.phone, name: u.name, plan_id: '', amount_paid: '' })} className="btn-outline !px-2.5 !py-1.5 text-xs">Renew</button>{u.has_password && <button onClick={async () => { if (confirm(`Reset the login password of ${u.name}? They will need to set a new one.`)) { await A.post(`/members/${u.id}/reset-password`); toast('Password reset'); load(); } }} className="btn-ghost !px-2 !py-1.5 text-xs" title="Reset customer password">Reset login</button>}</div></td></tr>))}</tbody></table>
          {list.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No customers match.</p>}<div className="px-3 pb-3"><Pager {...pg.pager} /></div></div>)}
      {add && <AddMember A={A} plans={plans} init={add} onClose={() => setAdd(null)} onDone={() => { setAdd(null); load(); }} />}
    </div>
  );
}

function AddMember({ A, plans, init, onClose, onDone }) {
  const [p, setP] = useState({ ...init, plan_id: init.plan_id || plans.find((x) => x.is_active)?.id || '' }); const [busy, setBusy] = useState(false);
  const submit = async (e) => { e.preventDefault(); setBusy(true); try { const r = await A.post('/members', p); toast(`Plan active till ${fmtDate(r.expiry)}`); onDone(); } catch (err) { toast(err.message, 'err'); } finally { setBusy(false); } };
  return (
    <Modal title="Activate / extend VIP plan" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div><label className="label">Mobile number</label><input className="input" required maxLength={10} inputMode="numeric" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value.replace(/\D/g, '') })} /></div>
        <div><label className="label">Name (needed for new customers)</label><input className="input" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></div>
        <div className="grid grid-cols-2 gap-3"><div><label className="label">Plan</label><select className="input" value={p.plan_id} onChange={(e) => setP({ ...p, plan_id: Number(e.target.value) })}>{plans.map((x) => <option key={x.id} value={x.id}>{x.name} · ₹{x.price} · {x.duration_days} days{x.is_active ? '' : ' (hidden)'}</option>)}</select></div>
          <div><label className="label">Amount received ₹ (blank = plan price)</label><input className="input" type="number" min="0" value={p.amount_paid} onChange={(e) => setP({ ...p, amount_paid: e.target.value })} /></div></div>
        <button disabled={busy || p.phone.length !== 10 || !p.plan_id} className="btn-primary w-full">Activate plan</button>
      </form>
    </Modal>
  );
}
