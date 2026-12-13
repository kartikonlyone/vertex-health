import { useState } from 'react';
import { Bell } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Modal, toast } from './ui';

export default function NotifyModal({ product, onClose }) {
  const { phone: saved, rememberPhone } = useAuth();
  const [phone, setPhone] = useState(saved || '');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const r = await api.notify(product.id, phone); rememberPhone(phone); toast(r.message); onClose(); }
    catch (err) { toast(err.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <Modal title="Notify me when available" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600"><b>{product.name}</b> is out of stock. Share your WhatsApp number and we'll message you as soon as it's back.</p>
        <div><label className="label">Mobile number</label><input className="input" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} placeholder="10-digit mobile number" autoFocus /></div>
        <button disabled={busy || phone.length !== 10} className="btn-primary w-full"><Bell size={16} />Notify Me</button>
      </form>
    </Modal>
  );
}
