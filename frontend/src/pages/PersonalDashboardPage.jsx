import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Bell,
  Check,
  Copy,
  Download,
  FileText,
  Gift,
  Plus,
  Share2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import api from '../api/client';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ProductCard } from '../components/ProductCard';
import { useToast } from '../context/ToastContext';
import { extractApiError, formatDate, formatDateTime, formatINR } from '../utils/format';

export function PersonalDashboardPage() {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copiedRef, setCopiedRef] = useState(false);

  const [gcForm, setGcForm] = useState({ recipient_email: '', amount: '2000', message: '' });
  const [warrantyForm, setWarrantyForm] = useState({
    product: '',
    order_number: '',
    serial_number: '',
    customer_name: '',
    customer_email: '',
    purchase_date: new Date().toISOString().slice(0, 10),
  });

  const loadHub = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, invRes, prodRes] = await Promise.all([
        api.get('/auth/personal-dashboard/'),
        api.get('/orders/invoices/'),
        api.get('/products/?page_size=50'),
      ]);
      setData(dashRes.data);
      setInvoices(invRes.data || []);
      const plist = prodRes.data.results || [];
      setProducts(plist);
      setWarrantyForm((prev) => ({
        ...prev,
        product: prev.product || plist[0]?.id || '',
        customer_name: prev.customer_name || `${dashRes.data.user.first_name} ${dashRes.data.user.last_name}`.trim(),
        customer_email: prev.customer_email || dashRes.data.user.email,
      }));
    } catch {
      showToast('Failed to load your personal dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadHub();
  }, [loadHub]);

  const handleBuyGiftCard = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/engagement/gift-cards/', gcForm);
      showToast(`Gift card ${res.data.code} issued for ${res.data.recipient_email}!`);
      setGcForm({ recipient_email: '', amount: '2000', message: '' });
      loadHub();
    } catch (err) {
      showToast(extractApiError(err, 'Could not issue gift card.'), 'error');
    }
  };

  const handleRegisterWarranty = async (e) => {
    e.preventDefault();
    try {
      await api.post('/engagement/warranties/', warrantyForm);
      showToast('Hardware warranty registered!');
      setWarrantyForm((prev) => ({ ...prev, serial_number: '', order_number: '' }));
      loadHub();
    } catch (err) {
      showToast(extractApiError(err, 'Warranty registration failed.'), 'error');
    }
  };

  const handleMarkNotificationsRead = async () => {
    try {
      await api.post('/engagement/notifications/mark-read/', {});
      showToast('All notifications marked read.', 'info');
      loadHub();
    } catch {
      // Ignore
    }
  };

  const handleDownloadInvoice = async (orderNumber) => {
    try {
      const res = await api.get(`/orders/${orderNumber}/invoice/`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `ElectroNova-Invoice-${orderNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      showToast('Failed to download invoice.', 'error');
    }
  };

  const copyReferralLink = () => {
    const url = `${window.location.origin}/register?ref=${data.referral_code}`;
    navigator.clipboard?.writeText(url);
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
    showToast('Referral invite link copied!');
  };

  if (loading || !data) return <LoadingSpinner label="Loading your ElectroNova Rewards & Hub..." />;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-purple-glow">Personalized Hub</span>
          <h1 className="font-display text-3xl font-bold text-white">
            Welcome, {data.user.first_name || data.user.username}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/orders" className="btn-secondary text-xs">My Orders ({data.stats.total_orders})</Link>
          <Link to="/profile" className="btn-primary text-xs">Account Settings</Link>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-5 space-y-1.5">
          <div className="text-xs text-silver-400 flex items-center justify-between">
            Loyalty Balance <Award className="w-4 h-4 text-purple-glow" />
          </div>
          <div className="font-display text-2xl font-bold text-white">{data.stats.loyalty_points} pts</div>
          <div className="text-[11px] text-emerald-300">Worth {formatINR(data.stats.loyalty_points)} at checkout</div>
        </div>
        <div className="glass-card p-5 space-y-1.5">
          <div className="text-xs text-silver-400 flex items-center justify-between">
            Referral Code <Share2 className="w-4 h-4 text-purple-glow" />
          </div>
          <div className="font-mono text-xl font-bold text-purple-glow">{data.referral_code}</div>
          <button type="button" onClick={copyReferralLink} className="text-[11px] text-silver-300 hover:text-white inline-flex items-center gap-1">
            {copiedRef ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            {copiedRef ? 'Copied invite link' : 'Copy invite link (+250 pts)'}
          </button>
        </div>
        <div className="glass-card p-5 space-y-1.5">
          <div className="text-xs text-silver-400 flex items-center justify-between">
            Lifetime Spend <Sparkles className="w-4 h-4 text-amber-400" />
          </div>
          <div className="font-display text-2xl font-bold text-white">{formatINR(data.stats.total_spent)}</div>
          <div className="text-[11px] text-silver-400">{data.stats.lifetime_points} lifetime pts earned</div>
        </div>
        <div className="glass-card p-5 space-y-1.5">
          <div className="text-xs text-silver-400 flex items-center justify-between">
            Notifications <Bell className="w-4 h-4 text-purple-glow" />
          </div>
          <div className="font-display text-2xl font-bold text-white">{data.stats.unread_notifications} unread</div>
          <button type="button" onClick={handleMarkNotificationsRead} className="text-[11px] text-purple-glow hover:underline">
            Mark all as read
          </button>
        </div>
      </div>

      {/* Loyalty Ledger & Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
            <Award className="w-5 h-5 text-purple-glow" /> Loyalty Points History
          </h2>
          <div className="space-y-2.5 max-h-64 overflow-y-auto">
            {data.loyalty.transactions?.length === 0 ? (
              <p className="text-xs text-silver-400">Complete an order or invite friends to earn points.</p>
            ) : (
              data.loyalty.transactions.map((tx) => (
                <div key={tx.id} className="p-3 rounded-xl bg-obsidian-950/70 border border-white/10 flex justify-between text-xs">
                  <div>
                    <div className="font-medium text-white">{tx.tx_type_display}</div>
                    <div className="text-silver-400">{tx.note}</div>
                  </div>
                  <div className={`font-mono font-bold ${tx.points_delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {tx.points_delta >= 0 ? `+${tx.points_delta}` : tx.points_delta} pts
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-card p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-purple-glow" /> Delivery & Reward Alerts
          </h2>
          <div className="space-y-2.5 max-h-64 overflow-y-auto">
            {data.notifications?.length === 0 ? (
              <p className="text-xs text-silver-400">No notifications yet.</p>
            ) : (
              data.notifications.map((n) => (
                <Link
                  key={n.id}
                  to={n.link || '/orders'}
                  className={`block p-3 rounded-xl border text-xs transition-colors ${
                    n.is_read ? 'bg-obsidian-950/50 border-white/5 text-silver-400' : 'bg-purple-electric/10 border-purple-electric/40 text-white'
                  }`}
                >
                  <div className="font-semibold">{n.title}</div>
                  <div className="text-silver-300 mt-0.5">{n.message}</div>
                  <div className="text-[10px] text-silver-500 mt-1">{formatDateTime(n.created_at)}</div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Gift Cards & Warranty Registration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
            <Gift className="w-5 h-5 text-purple-glow" /> ElectroNova Digital Gift Cards
          </h2>
          <div className="space-y-2.5">
            {data.gift_cards.map((gc) => (
              <div key={gc.id} className="p-3.5 rounded-xl bg-obsidian-950/75 border border-purple-electric/30 flex justify-between items-center text-xs">
                <div>
                  <div className="font-mono font-bold text-purple-glow">{gc.code}</div>
                  <div className="text-silver-400">For: {gc.recipient_email} • Expires {formatDate(gc.expires_at)}</div>
                </div>
                <div className="font-display font-bold text-base text-white">{formatINR(gc.current_balance)}</div>
              </div>
            ))}
          </div>

          <form onSubmit={handleBuyGiftCard} className="pt-4 border-t border-white/10 space-y-3">
            <div className="text-xs font-semibold text-silver-200 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-purple-glow" /> Issue New Gift Card
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="email"
                required
                placeholder="Recipient Email"
                value={gcForm.recipient_email}
                onChange={(e) => setGcForm({ ...gcForm, recipient_email: e.target.value })}
                className="input-field text-xs"
              />
              <input
                type="number"
                min="500"
                max="50000"
                required
                placeholder="Amount (₹)"
                value={gcForm.amount}
                onChange={(e) => setGcForm({ ...gcForm, amount: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <input
              placeholder="Personal gift message (optional)"
              value={gcForm.message}
              onChange={(e) => setGcForm({ ...gcForm, message: e.target.value })}
              className="input-field text-xs"
            />
            <button type="submit" className="btn-primary text-xs">Buy & Send Gift Card</button>
          </form>
        </div>

        <div className="glass-card p-6 space-y-5">
          <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-purple-glow" /> Warranty Registration
          </h2>
          {data.warranties?.length > 0 && (
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {data.warranties.map((w) => (
                <div key={w.id} className="p-3 rounded-xl bg-obsidian-950/70 border border-white/10 flex justify-between text-xs">
                  <div>
                    <div className="font-medium text-white">{w.product_name}</div>
                    <div className="font-mono text-silver-400">SN: {w.serial_number}</div>
                  </div>
                  <div className="text-right">
                    <span className="text-emerald-300 font-semibold">{w.status}</span>
                    <div className="text-[11px] text-silver-400">Valid till {formatDate(w.expiry_date)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleRegisterWarranty} className="pt-3 border-t border-white/10 space-y-3">
            <select
              value={warrantyForm.product}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, product: e.target.value })}
              className="input-field text-xs"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                placeholder="Hardware Serial Number"
                value={warrantyForm.serial_number}
                onChange={(e) => setWarrantyForm({ ...warrantyForm, serial_number: e.target.value })}
                className="input-field text-xs font-mono"
              />
              <input
                type="date"
                required
                value={warrantyForm.purchase_date}
                onChange={(e) => setWarrantyForm({ ...warrantyForm, purchase_date: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <input
              placeholder="Order Number (optional)"
              value={warrantyForm.order_number}
              onChange={(e) => setWarrantyForm({ ...warrantyForm, order_number: e.target.value })}
              className="input-field text-xs font-mono"
            />
            <button type="submit" className="btn-secondary text-xs">Register Hardware Warranty</button>
          </form>
        </div>
      </div>

      {/* Invoice History */}
      <div className="glass-card p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
          <FileText className="w-5 h-5 text-purple-glow" /> Invoice History
        </h2>
        {invoices.length === 0 ? (
          <p className="text-xs text-silver-400">No invoices available yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-white/10 text-silver-400 uppercase">
                <tr>
                  <th className="py-2.5">Order #</th>
                  <th className="py-2.5">Date</th>
                  <th className="py-2.5">Amount</th>
                  <th className="py-2.5">Payment</th>
                  <th className="py-2.5 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {invoices.map((inv) => (
                  <tr key={inv.order_number}>
                    <td className="py-2.5 font-mono text-white">
                      <Link to={`/orders/${inv.order_number}`} className="hover:text-purple-glow">{inv.order_number}</Link>
                    </td>
                    <td className="py-2.5 text-silver-400">{formatDate(inv.created_at)}</td>
                    <td className="py-2.5 font-mono text-white">{formatINR(inv.total_amount)}</td>
                    <td className="py-2.5 text-silver-300">{inv.payment_status}</td>
                    <td className="py-2.5 text-right">
                      <button type="button" onClick={() => handleDownloadInvoice(inv.order_number)} className="btn-secondary py-1 px-2.5 text-[11px]">
                        <Download className="w-3 h-3" /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recently Viewed */}
      {data.recently_viewed?.length > 0 && (
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-white">Recently Viewed</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {data.recently_viewed.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      )}
    </div>
  );
}
