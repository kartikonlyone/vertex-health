import { MessageCircle, ShieldCheck, Truck, BadgeCheck, Clock } from 'lucide-react';
import { Logo } from './Navbar';
import { waLink } from '../utils';

export default function Footer({ config, onPolicy }) {
  const wa = config ? waLink(config.whatsapp_number, 'Hi Vertex Health, I need help.') : '#';
  return (
    <footer className="mt-12 bg-slate-900 text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-4">
        <div className="md:col-span-2"><Logo light /><p className="mt-3 max-w-sm text-sm text-slate-400">Genuine skincare, baby care and home healthcare products delivered to your door in scheduled slots, with wholesale prices for VIP members.</p>
          <a href={wa} target="_blank" rel="noreferrer" className="btn mt-4 bg-[#25D366] text-white hover:brightness-95"><MessageCircle size={16} />WhatsApp support</a></div>
        <div><h4 className="mb-3 text-sm font-bold text-white">Policies</h4>
          <ul className="space-y-2 text-sm">{[['privacy', 'Privacy Policy'], ['refund', 'Return & Refund Policy'], ['vip', 'VIP Membership Terms'], ['about', 'What we sell']].map(([k, l]) => <li key={k}><button onClick={() => onPolicy(k)} className="hover:text-white">{l}</button></li>)}</ul></div>
        <div><h4 className="mb-3 text-sm font-bold text-white">Why Vertex Health</h4>
          <ul className="space-y-2 text-sm"><li className="flex gap-2"><BadgeCheck size={16} className="text-teal-400" />100% genuine, batch-checked</li><li className="flex gap-2"><Clock size={16} className="text-teal-400" />Scheduled delivery slots</li><li className="flex gap-2"><Truck size={16} className="text-teal-400" />Free delivery above ₹{config?.free_delivery_min ?? 399}</li><li className="flex gap-2"><ShieldCheck size={16} className="text-teal-400" />Pay on delivery (COD / UPI)</li></ul></div>
      </div>
      <div className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">© {new Date().getFullYear()} Vertex Health. Products listed are not prescription medicines. Information is not medical advice.</div>
    </footer>
  );
}
