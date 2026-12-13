import { Modal } from './ui';

export const POLICIES = {
  privacy: { title: 'Privacy Policy', body: [
    ['What we collect', 'Your name, mobile number, delivery address and order history, collected only to deliver your orders and manage your VIP membership.'],
    ['How we use it', 'To confirm and deliver orders, send order updates and restock alerts on WhatsApp/SMS, and prevent fraud. We never sell your personal data.'],
    ['Sharing', 'Your name, phone and address are shared with our delivery partner only for delivering your order.'],
    ['Your choices', 'Message us on WhatsApp anytime to correct or delete your data. Order records may be retained as required for accounting.'],
  ] },
  refund: { title: 'Return & Refund Policy', body: [
    ['Eligible returns', 'Wrong, damaged, leaking or expired products can be returned at the time of delivery or within 24 hours with a photo/video of the product and packaging.'],
    ['Not returnable', 'For hygiene and safety, opened skincare, baby care, personal hygiene products, sanitary & adult-care products and used medical devices cannot be returned unless defective on arrival.'],
    ['Devices', 'Medical devices carry the brand warranty. We will help you reach the brand service centre; defective-on-arrival devices are replaced within 48 hours.'],
    ['Refunds', 'Approved refunds are paid by UPI within 3 to 5 working days. Replacements are delivered in the next available slot.'],
    ['Cancellations', 'Orders can be cancelled before they are packed. Message us on WhatsApp with your order number.'],
  ] },
  vip: { title: 'VIP Membership Terms', body: [
    ['Plans', 'Monthly ₹99 (30 days), Quarterly ₹249 (90 days), Yearly ₹499 (365 days). Plans start on the order date, or extend your current plan if you are already a member.'],
    ['Benefits', 'VIP member prices on every product and free delivery above the member minimum order value while your plan is active.'],
    ['Payment', 'The membership fee is paid with your order (COD / UPI on delivery). If that order is cancelled or returned undelivered, the membership is cancelled as well.'],
    ['Non-refundable', 'Once the order is delivered, membership fees are non-refundable and non-transferable.'],
    ['Fair use', 'VIP prices are for personal / household purchases. We may refuse bulk or resale quantities and can change member prices with the market. Prices shown at checkout are final.'],
  ] },
  about: { title: 'What we sell', body: [
    ['Our range', 'Skincare, baby care, medical devices (BP monitors, glucometers, thermometers), ortho supports, personal hygiene and wellness products.'],
    ['Not sold here', 'We do not sell prescription medicines (Schedule H/H1), antibiotics, painkillers or cough syrups. Please consult your doctor and use a licensed pharmacy for those.'],
    ['Medical advice', 'Information on this site is not medical advice. Consult a doctor before using any health product.'],
  ] },
};

export default function PolicyModal({ id, onClose }) {
  const p = POLICIES[id];
  return (
    <Modal title={p.title} onClose={onClose}>
      <div className="space-y-4">{p.body.map(([h, t]) => <div key={h}><h4 className="text-sm font-bold text-slate-900">{h}</h4><p className="mt-0.5 text-sm leading-relaxed text-slate-600">{t}</p></div>)}</div>
    </Modal>
  );
}
