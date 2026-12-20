import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { inr2, upiLink } from '../utils';

// UPI QR for the amount that is still due. The amount comes from the live bill, so rejecting an item updates the QR automatically.
export default function UpiQr({ upi, name, amount, order, size = 160 }) {
  const [svg, setSvg] = useState('');
  const link = upi && amount > 0 ? upiLink({ upi, name, amount, order }) : '';
  useEffect(() => {
    let on = true;
    if (!link) { setSvg(''); return undefined; }
    QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then((s) => on && setSvg(s)).catch(() => on && setSvg(''));
    return () => { on = false; };
  }, [link]);
  if (!link) return null;
  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-3" data-testid="upi-qr">
      <div className="shrink-0 bg-white [&>svg]:h-full [&>svg]:w-full" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} role="img" aria-label={`UPI QR for ${inr2(amount)}`} />
      <div className="min-w-0 text-sm">
        <div className="text-[11px] font-bold uppercase text-slate-400">Scan to pay with any UPI app</div>
        <div className="text-2xl font-extrabold text-slate-900" data-testid="upi-amount">{inr2(amount)}</div>
        <div className="break-all text-xs text-slate-500">{upi}</div>
        <a href={link} className="no-print mt-1 inline-block text-xs font-semibold text-brand underline">Open in UPI app</a>
      </div>
    </div>
  );
}
