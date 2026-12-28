import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  MapPin,
  PackageCheck,
  RotateCcw,
  Truck,
  XCircle,
} from 'lucide-react';
import api from '../api/client';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { STATUS_BADGE_MAP, extractApiError, formatDate, formatDateTime, formatINR } from '../utils/format';

const TRACKING_STEPS = ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export function OrderDetailPage() {
  const { orderNumber } = useParams();
  const [searchParams] = useSearchParams();
  const guestToken = searchParams.get('token') || '';
  const tokenQuery = guestToken ? `?token=${encodeURIComponent(guestToken)}` : '';

  const { showToast } = useToast();
  const { fetchCartAndWishlist } = useCart();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const loadOrder = useCallback(() => {
    setLoading(true);
    api
      .get(`/orders/${orderNumber}/${tokenQuery}`)
      .then((res) => setOrder(res.data))
      .catch(() => setOrder(null))
      .finally(() => setLoading(false));
  }, [orderNumber, tokenQuery]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleDownloadInvoice = async () => {
    try {
      const res = await api.get(`/orders/${orderNumber}/invoice/${tokenQuery}`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', `ElectroNova-Invoice-${orderNumber}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      showToast(extractApiError(err, 'Unable to download invoice.'), 'error');
    }
  };

  const handleCancelOrder = async () => {
    if (!window.confirm('Are you sure you want to cancel this order?')) return;
    setActionBusy(true);
    try {
      const res = await api.post(`/orders/${orderNumber}/cancel/`, { guest_token: guestToken || undefined });
      setOrder(res.data);
      showToast('Order cancelled successfully.');
    } catch (err) {
      showToast(extractApiError(err, 'Could not cancel order.'), 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!window.Razorpay) {
      showToast('Razorpay SDK not loaded. Refresh and try again.', 'error');
      return;
    }
    setActionBusy(true);
    try {
      const res = await api.post(`/payments/retry/${orderNumber}/`, { guest_token: guestToken || undefined });
      const { razorpay } = res.data;
      const rzp = new window.Razorpay({
        key: razorpay.key_id,
        amount: razorpay.amount_paise,
        currency: razorpay.currency,
        name: 'ElectroNova',
        description: razorpay.description,
        order_id: razorpay.order_id,
        prefill: razorpay.prefill,
        theme: { color: '#8B5CF6' },
        handler: async (resp) => {
          await api.post('/payments/verify/', {
            razorpay_order_id: resp.razorpay_order_id,
            razorpay_payment_id: resp.razorpay_payment_id,
            razorpay_signature: resp.razorpay_signature,
            guest_token: guestToken || undefined,
          });
          await fetchCartAndWishlist();
          showToast('Payment verified and order confirmed!');
          loadOrder();
          setActionBusy(false);
        },
        modal: { ondismiss: () => setActionBusy(false) },
      });
      rzp.open();
    } catch (err) {
      showToast(extractApiError(err, 'Could not retry payment.'), 'error');
      setActionBusy(false);
    }
  };

  const handleSubmitReturn = async (e) => {
    e.preventDefault();
    if (!returnReason.trim()) return;
    setSubmittingReturn(true);
    try {
      await api.post(`/orders/${orderNumber}/return-request/`, {
        reason: returnReason.trim(),
        guest_token: guestToken || undefined,
      });
      setReturnReason('');
      showToast('Return / refund request submitted for review.');
      loadOrder();
    } catch (err) {
      showToast(extractApiError(err, 'Unable to submit return request.'), 'error');
    } finally {
      setSubmittingReturn(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading order details..." />;

  if (!order) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-white">Order Not Found</h1>
        <Link to="/shop" className="btn-primary inline-flex">Back to Store</Link>
      </div>
    );
  }

  const currentStepIndex = TRACKING_STEPS.indexOf(order.status);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {searchParams.get('paid') === 'true' && (
        <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <p className="text-sm font-medium">
            Payment confirmed! Confirmation email dispatched to {order.shipping_email}.
          </p>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white font-mono">{order.order_number}</h1>
            <span className={`px-3 py-1 rounded-full text-xs border ${STATUS_BADGE_MAP[order.status] || ''}`}>
              {order.status_display}
            </span>
            <span className={`px-3 py-1 rounded-full text-xs border ${STATUS_BADGE_MAP[order.payment_status] || ''}`}>
              {order.payment_status_display}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-silver-400 mt-1.5">
            <span>Placed on {formatDateTime(order.created_at)}</span>
            {order.estimated_delivery && (
              <span className="inline-flex items-center gap-1 text-purple-glow">
                <Calendar className="w-3.5 h-3.5" /> Est. Delivery: {formatDate(order.estimated_delivery)}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={handleDownloadInvoice} className="btn-secondary text-xs">
            <Download className="w-4 h-4" /> Download Invoice PDF
          </button>
          {order.payment_status !== 'PAID' && order.status !== 'CANCELLED' && (
            <button type="button" disabled={actionBusy} onClick={handleRetryPayment} className="btn-primary text-xs">
              <CreditCard className="w-4 h-4" /> Pay Now
            </button>
          )}
          {order.is_cancellable && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleCancelOrder}
              className="btn-secondary text-xs border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
            >
              <XCircle className="w-4 h-4" /> Cancel Order
            </button>
          )}
        </div>
      </div>

      {order.status !== 'CANCELLED' && order.status !== 'FAILED' && (
        <div className="glass-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-semibold text-white flex items-center gap-2">
              <Truck className="w-4 h-4 text-purple-glow" /> Shipment Progress
            </h2>
            {order.tracking_number && (
              <span className="text-xs font-mono text-purple-glow">
                {order.carrier || 'Courier'}: {order.tracking_number}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
            {TRACKING_STEPS.map((step, idx) => {
              const reached = currentStepIndex >= idx;
              return (
                <div
                  key={step}
                  className={`p-3 rounded-xl border text-center text-xs transition-colors ${
                    reached ? 'bg-purple-electric/15 border-purple-electric/50 text-white' : 'bg-obsidian-950/60 border-white/10 text-silver-500'
                  }`}
                >
                  <PackageCheck className={`w-4 h-4 mx-auto mb-1 ${reached ? 'text-purple-glow' : 'text-silver-600'}`} />
                  {step.replaceAll('_', ' ')}
                </div>
              );
            })}
          </div>

          {order.shipment_events?.length > 0 && (
            <div className="pt-4 border-t border-white/10 space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-silver-400">Shipment Checkpoints</div>
              {order.shipment_events.map((ev) => (
                <div key={ev.id} className="flex flex-wrap justify-between gap-2 text-xs p-2.5 rounded-lg bg-obsidian-950/65 border border-white/5">
                  <div>
                    <span className="font-semibold text-purple-glow mr-2">{ev.status}</span>
                    <span className="text-silver-200">{ev.description}</span>
                    <span className="text-silver-500 ml-2">({ev.location})</span>
                  </div>
                  <span className="font-mono text-silver-400">{formatDateTime(ev.timestamp)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="glass-card p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-white">Ordered Items</h2>
            <div className="divide-y divide-white/10">
              {order.items.map((item) => (
                <div key={item.id} className="py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-xl bg-obsidian-950 border border-white/10 overflow-hidden shrink-0">
                      {item.product_image && <img src={item.product_image} alt={item.product_name} className="w-full h-full object-cover" />}
                    </div>
                    <div className="min-w-0">
                      <Link to={`/product/${item.product_slug}`} className="font-medium text-white hover:text-purple-glow truncate block">
                        {item.product_name} {item.variant_name ? `(${item.variant_name})` : ''}
                      </Link>
                      <p className="text-xs text-silver-400">
                        {formatINR(item.final_unit_price)} × {item.quantity} • SKU {item.product_sku}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono font-semibold text-white shrink-0">{formatINR(item.line_total)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Return & Refund Request Section */}
          {(order.status === 'DELIVERED' || order.return_requests?.length > 0 || order.refunds?.length > 0) && (
            <div className="glass-card p-6 space-y-4">
              <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-purple-glow" /> Returns & Refunds
              </h3>

              {order.refunds?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-silver-400">Refund Transactions</p>
                  {order.refunds.map((rf) => (
                    <div key={rf.id} className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-emerald-300 font-mono">{formatINR(rf.amount)} • {rf.status}</span>
                        <span className="text-silver-400">{formatDateTime(rf.created_at)}</span>
                      </div>
                      {rf.razorpay_refund_id && (
                        <p className="text-[11px] font-mono text-silver-400">Refund Ref: {rf.razorpay_refund_id}</p>
                      )}
                      {rf.reason && <p className="text-silver-300">Note: {rf.reason}</p>}
                    </div>
                  ))}
                </div>
              )}

              {order.return_requests?.map((rr) => (
                <div key={rr.id} className="p-3.5 rounded-xl bg-obsidian-950/70 border border-white/10 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold text-white">Status: {rr.status_display}</span>
                    <span className="text-silver-500">{formatDateTime(rr.created_at)}</span>
                  </div>
                  <p className="text-silver-300">Reason: {rr.reason}</p>
                  {rr.admin_note && <p className="text-purple-glow">Store Note: {rr.admin_note}</p>}
                </div>
              ))}

              {order.status === 'DELIVERED' && (
                <form onSubmit={handleSubmitReturn} className="space-y-3">
                  <textarea
                    required
                    rows={3}
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    placeholder="Describe defect, transit damage, or return reason..."
                    className="input-field text-xs"
                  />
                  <button type="submit" disabled={submittingReturn} className="btn-secondary text-xs">
                    {submittingReturn ? 'Submitting...' : 'Request Return / Refund'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="glass-card p-6 space-y-3 text-sm">
            <h3 className="font-display font-semibold text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-purple-glow" /> Delivery Address
            </h3>
            <p className="font-medium text-silver-100">{order.shipping_full_name}</p>
            <p className="text-silver-400 text-xs">
              {order.shipping_address_line1}
              {order.shipping_address_line2 ? `, ${order.shipping_address_line2}` : ''}
            </p>
            <p className="text-silver-400 text-xs">
              {order.shipping_city}, {order.shipping_state} - {order.shipping_postal_code}
            </p>
            <p className="text-silver-400 text-xs">Phone: {order.shipping_phone}</p>
          </div>

          <div className="glass-card p-6 space-y-2.5 text-sm">
            <h3 className="font-display font-semibold text-white mb-2">Payment Summary</h3>
            <div className="flex justify-between text-silver-300">
              <span>Subtotal</span>
              <span>{formatINR(order.subtotal)}</span>
            </div>
            {Number(order.discount_amount) > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Discount ({order.coupon_code})</span>
                <span>-{formatINR(order.discount_amount)}</span>
              </div>
            )}
            {Number(order.loyalty_discount) > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Loyalty Redeemed ({order.loyalty_points_used} pts)</span>
                <span>-{formatINR(order.loyalty_discount)}</span>
              </div>
            )}
            {Number(order.gift_card_discount) > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Gift Card ({order.gift_card_code})</span>
                <span>-{formatINR(order.gift_card_discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-silver-300">
              <span>Shipping</span>
              <span>{Number(order.shipping_charge) === 0 ? 'Free' : formatINR(order.shipping_charge)}</span>
            </div>
            <div className="flex justify-between pt-2.5 border-t border-white/10 font-display font-bold text-base text-white">
              <span>Total</span>
              <span>{formatINR(order.total_amount)}</span>
            </div>
            {order.payment?.razorpay_payment_id && (
              <p className="text-[11px] font-mono text-silver-400 pt-2">
                Razorpay ID: {order.payment.razorpay_payment_id}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
