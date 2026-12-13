import { useState } from 'react';
import { BadgeCheck, Crown, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Modal, toast } from './ui';
import { fmtDate } from '../utils';

export default function MemberCheckModal({ onClose, onJoin }) {
  const auth = useAuth();
  const [phone, setPhone] = useState(auth.phone || '');
  const [res, setRes] = useState(null); const [busy, setBusy] = useState(false);
  const check = async (e) => {
    e.preventDefault(); setBusy(true);
    try { setRes(await auth.verify(phone)); } catch (err) { toast(err.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal title="VIP Member Check" onClose={onClose}>
      <form onSubmit={check} className="space-y-3">
        <p className="text-sm text-slate-600">Enter the mobile number you registered with to unlock VIP member prices instantly.</p>
        <input className="input" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => { setPhone(e.target.value.replace(/\D/g, '')); setRes(null); }} placeholder="10-digit mobile number" autoFocus />
        <button disabled={phone.length !== 10 || busy} className="btn-primary w-full"><Crown size={16} />Check VIP status</button>
      </form>
      {res?.is_member && (
        <div className="mt-4 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-800">
          <div className="flex items-center gap-2 font-bold"><BadgeCheck size={18} />Welcome back, {res.name}!</div>
          <p className="mt-1">VIP {res.plan} plan active until <b>{fmtDate(res.expiry)}</b>. Member prices are now applied across the store.</p>
          <button onClick={onClose} className="btn-primary mt-3 w-full">Start saving</button>
        </div>)}
      {res && !res.is_member && (
        <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-center gap-2 font-bold"><XCircle size={18} />No active VIP plan for this number</div>
          <p className="mt-1">Join from ₹99 and save on your very first order.</p>
          <button onClick={onJoin} className="btn mt-3 w-full bg-amber-500 text-white hover:bg-amber-600">See VIP plans</button>
        </div>)}
    </Modal>
  );
}
