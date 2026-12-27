import { useState } from 'react';
import { ChevronDown, Cpu, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import api from '../api/client';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../utils/format';

export function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div className="space-y-4">
        <span className="text-xs font-semibold uppercase tracking-widest text-purple-glow">About ElectroNova</span>
        <h1 className="font-display text-4xl font-bold text-white">Engineered for Precision Commerce</h1>
        <p className="text-silver-300 leading-relaxed">
          ElectroNova is a single-vendor flagship electronics destination built around verified hardware, transparent pricing, and direct manufacturer warranties. Every smartphone, laptop, audio rig, wearable, and camera in our catalog is sourced through authorized distribution channels and inspected before dispatch.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass-card p-6 space-y-2">
          <Cpu className="w-6 h-6 text-purple-glow" />
          <h3 className="font-display font-semibold text-white">Curated Hardware</h3>
          <p className="text-xs text-silver-400 leading-relaxed">Only flagship silicon, calibrated displays, and studio-grade peripherals make our roster.</p>
        </div>
        <div className="glass-card p-6 space-y-2">
          <ShieldCheck className="w-6 h-6 text-purple-glow" />
          <h3 className="font-display font-semibold text-white">Cryptographic Checkout</h3>
          <p className="text-xs text-silver-400 leading-relaxed">Server-side price validation paired with HMAC-SHA256 verified Razorpay transactions.</p>
        </div>
        <div className="glass-card p-6 space-y-2">
          <Mail className="w-6 h-6 text-purple-glow" />
          <h3 className="font-display font-semibold text-white">Dedicated Concierge</h3>
          <p className="text-xs text-silver-400 leading-relaxed">Direct warranty support, instant GST PDF invoices, and real-time shipment tracking.</p>
        </div>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { showToast } = useToast();
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await api.post('/auth/contact/', form);
      showToast('Message received! Our hardware support desk will reply shortly.');
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      showToast(extractApiError(err, 'Failed to send message.'), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 lg:grid-cols-2 gap-10">
      <div className="space-y-6">
        <h1 className="font-display text-4xl font-bold text-white">Contact ElectroNova</h1>
        <p className="text-silver-300 text-sm leading-relaxed">
          Need help choosing workstation specs, tracking an order, or requesting GST billing details? Send us a message directly.
        </p>
        <div className="space-y-4 text-sm text-silver-300">
          <div className="flex items-center gap-3"><Mail className="w-4 h-4 text-purple-glow" /> support@electronova.store</div>
          <div className="flex items-center gap-3"><Phone className="w-4 h-4 text-purple-glow" /> +91 80 4123 8900 (Mon–Sat, 9 AM – 7 PM IST)</div>
          <div className="flex items-center gap-3"><MapPin className="w-4 h-4 text-purple-glow" /> ElectroNova Flagship Hub, Indiranagar, Bengaluru 560038</div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="glass-card p-6 space-y-4">
        <input required placeholder="Your Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input-field" />
        <input required type="email" placeholder="Your Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input-field" />
        <input required placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="input-field" />
        <textarea required rows={4} placeholder="How can we help?" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="input-field" />
        <button type="submit" disabled={sending} className="btn-primary w-full">
          {sending ? 'Sending...' : 'Send Message'}
        </button>
      </form>
    </div>
  );
}

const FAQS = [
  ['Are all ElectroNova products brand-new and warranty-covered?', 'Yes. Every item ships sealed with official manufacturer warranty and a downloadable GST PDF invoice from your Order Details page.'],
  ['How does Razorpay payment verification work?', 'After you complete payment in the Razorpay checkout modal, ElectroNova verifies the cryptographic HMAC-SHA256 payment signature on the backend before confirming your order and deducting stock.'],
  ['When is shipping free?', 'All orders with a post-discount subtotal of ₹5,000 or more qualify for complimentary insured shipping. Orders under ₹5,000 carry a flat ₹199 shipping fee.'],
  ['Can I cancel an order after payment?', 'Yes, orders in Pending Payment, Confirmed, or Processing status can be cancelled directly from your Order Details page, automatically restoring inventory.'],
];

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState(0);
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
      <h1 className="font-display text-3xl font-bold text-white">Frequently Asked Questions</h1>
      <div className="space-y-3">
        {FAQS.map(([q, a], idx) => (
          <div key={q} className="glass-card overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenIdx(openIdx === idx ? -1 : idx)}
              className="w-full p-5 text-left flex items-center justify-between gap-4 font-display font-semibold text-white"
            >
              <span>{q}</span>
              <ChevronDown className={`w-4 h-4 text-purple-glow transition-transform ${openIdx === idx ? 'rotate-180' : ''}`} />
            </button>
            {openIdx === idx && <div className="px-5 pb-5 text-sm text-silver-300 leading-relaxed">{a}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PolicyPage({ title, sections }) {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <h1 className="font-display text-3xl font-bold text-white">{title}</h1>
      <div className="glass-card p-8 space-y-6">
        {sections.map(([heading, body]) => (
          <div key={heading} className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-purple-glow">{heading}</h2>
            <p className="text-sm text-silver-300 leading-relaxed">{body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
