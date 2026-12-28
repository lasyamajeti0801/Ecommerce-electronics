import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, CreditCard, Lock, ShieldCheck, Tag, UserCheck } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { extractApiError, formatINR } from '../utils/format';

export function CheckoutPage() {
  const { user, isAuthenticated } = useAuth();
  const { cart, clearCart, fetchCartAndWishlist } = useCart();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [addresses, setAddresses] = useState([]);
  const [couponCode, setCouponCode] = useState(location.state?.couponCode || '');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [loyaltyBalance, setLoyaltyBalance] = useState(0);
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [giftCardCode, setGiftCardCode] = useState('');
  const [appliedGiftCard, setAppliedGiftCard] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  const [form, setForm] = useState({
    shipping_full_name: `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || user?.username || '',
    shipping_phone: user?.profile?.phone || '',
    shipping_email: user?.email || '',
    shipping_address_line1: '',
    shipping_address_line2: '',
    shipping_city: '',
    shipping_state: '',
    shipping_postal_code: '',
    shipping_country: 'India',
    notes: '',
    save_address: true,
  });

  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .get('/engagement/loyalty/')
      .then((res) => setLoyaltyBalance(res.data.points_balance || 0))
      .catch(() => {});
    api
      .get('/auth/addresses/')
      .then((res) => {
        const list = res.data || [];
        setAddresses(list);
        const def = list.find((a) => a.is_default) || list[0];
        if (def) {
          setForm((prev) => ({
            ...prev,
            shipping_full_name: def.full_name,
            shipping_phone: def.phone,
            shipping_address_line1: def.address_line1,
            shipping_address_line2: def.address_line2 || '',
            shipping_city: def.city,
            shipping_state: def.state,
            shipping_postal_code: def.postal_code,
            shipping_country: def.country || 'India',
            save_address: false,
          }));
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    if (couponCode && Number(cart.subtotal) > 0) {
      api
        .post('/coupons/validate/', { code: couponCode, subtotal: cart.subtotal })
        .then((res) => setAppliedCoupon(res.data))
        .catch(() => setAppliedCoupon(null));
    }
  }, [couponCode, cart.subtotal]);

  const subtotal = Number(cart.subtotal || 0);
  const discount = appliedCoupon ? Number(appliedCoupon.discount_amount) : 0;
  const afterDiscount = Math.max(0, subtotal - discount);
  const pointsApplied = Math.min(Number(redeemPoints || 0), loyaltyBalance, Math.max(0, Math.floor(afterDiscount - 1)));
  const afterPoints = Math.max(0, afterDiscount - pointsApplied);
  const giftCardDiscount = appliedGiftCard
    ? Math.min(Number(appliedGiftCard.current_balance), Math.max(0, afterPoints - 1))
    : 0;
  const afterAllDiscounts = Math.max(0, afterPoints - giftCardDiscount);
  const shipping = afterDiscount === 0 ? 0 : afterDiscount >= 5000 ? 0 : 199;
  const finalTotal = afterAllDiscounts + shipping;

  const selectSavedAddress = (addr) => {
    setForm((prev) => ({
      ...prev,
      shipping_full_name: addr.full_name,
      shipping_phone: addr.phone,
      shipping_address_line1: addr.address_line1,
      shipping_address_line2: addr.address_line2 || '',
      shipping_city: addr.city,
      shipping_state: addr.state,
      shipping_postal_code: addr.postal_code,
      shipping_country: addr.country || 'India',
      save_address: false,
    }));
  };

  const handleValidateCoupon = async () => {
    if (!couponCode.trim()) {
      setAppliedCoupon(null);
      return;
    }
    try {
      const res = await api.post('/coupons/validate/', {
        code: couponCode.trim().toUpperCase(),
        subtotal,
      });
      setAppliedCoupon(res.data);
      showToast(`Coupon ${res.data.code} applied!`);
    } catch (err) {
      setAppliedCoupon(null);
      showToast(extractApiError(err, 'Invalid coupon code.'), 'error');
    }
  };

  const handleCheckoutAndPay = async (e) => {
    e.preventDefault();
    setCheckoutError('');

    if (!window.Razorpay) {
      setCheckoutError('Razorpay Checkout SDK could not load. Please verify internet connectivity and refresh.');
      return;
    }

    setProcessing(true);
    try {
      const payload = {
        ...form,
        coupon_code: appliedCoupon ? appliedCoupon.code : '',
        redeem_points: pointsApplied,
        gift_card_code: appliedGiftCard ? appliedGiftCard.code : '',
      };
      if (!isAuthenticated) {
        payload.items = cart.items.map((item) => ({
          product_id: item.product,
          quantity: item.quantity,
        }));
      }

      const res = await api.post('/orders/checkout/', payload);
      const { order, razorpay, guest_token } = res.data;
      const guestQuery = !isAuthenticated && guest_token ? `&token=${encodeURIComponent(guest_token)}` : '';
      const orderPath = `/orders/${order.order_number}`;

      const options = {
        key: razorpay.key_id,
        amount: razorpay.amount_paise,
        currency: razorpay.currency,
        name: razorpay.name || 'ElectroNova',
        description: razorpay.description,
        order_id: razorpay.order_id,
        prefill: razorpay.prefill,
        theme: { color: '#8B5CF6' },
        handler: async (rzpResponse) => {
          try {
            await api.post('/payments/verify/', {
              razorpay_order_id: rzpResponse.razorpay_order_id,
              razorpay_payment_id: rzpResponse.razorpay_payment_id,
              razorpay_signature: rzpResponse.razorpay_signature,
              guest_token: !isAuthenticated ? guest_token : undefined,
            });
            if (!isAuthenticated) {
              await clearCart();
            } else {
              await fetchCartAndWishlist();
            }
            showToast('Payment verified! Your ElectroNova order is confirmed.');
            navigate(`${orderPath}?paid=true${guestQuery}`);
          } catch (verifyErr) {
            showToast(extractApiError(verifyErr, 'Payment verification failed.'), 'error');
            navigate(`${orderPath}${guestQuery ? `?token=${encodeURIComponent(guest_token)}` : ''}`);
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: async () => {
            try {
              await api.post('/payments/failure/', {
                razorpay_order_id: razorpay.order_id,
                error_code: 'MODAL_DISMISSED',
                error_description: 'Payment popup closed before completion.',
                guest_token: !isAuthenticated ? guest_token : undefined,
              });
            } catch {
              // Ignore
            }
            setProcessing(false);
            showToast('Payment was cancelled. You can retry anytime from your order page.', 'info');
            navigate(`${orderPath}${guestQuery ? `?token=${encodeURIComponent(guest_token)}` : ''}`);
          },
        },
      };

      const rzpInstance = new window.Razorpay(options);
      rzpInstance.on('payment.failed', async (failResp) => {
        const errMeta = failResp.error || {};
        try {
          await api.post('/payments/failure/', {
            razorpay_order_id: razorpay.order_id,
            razorpay_payment_id: errMeta.metadata?.payment_id,
            error_code: errMeta.code || 'PAYMENT_FAILED',
            error_description: errMeta.description || 'Payment failed.',
            guest_token: !isAuthenticated ? guest_token : undefined,
          });
        } catch {
          // Ignore
        }
        setProcessing(false);
        setCheckoutError(errMeta.description || 'Razorpay payment failed. Please try again.');
      });

      rzpInstance.open();
    } catch (err) {
      setCheckoutError(extractApiError(err, 'Unable to initialize Razorpay checkout.'));
      setProcessing(false);
    }
  };

  if (!cart.items || cart.items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-white">No Items to Checkout</h1>
        <p className="text-sm text-silver-400">Add electronics to your cart before proceeding to checkout.</p>
        <Link to="/shop" className="btn-primary inline-flex">Browse Store</Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-bold text-white">Secure Checkout</h1>
        {!isAuthenticated && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-purple-electric/15 border border-purple-electric/35 text-xs text-purple-glow">
            <UserCheck className="w-4 h-4" /> Guest Checkout Enabled •{' '}
            <Link to="/login" state={{ from: { pathname: '/checkout' } }} className="underline text-white">
              Sign in for saved addresses
            </Link>
          </div>
        )}
      </div>

      {checkoutError && (
        <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 flex items-start gap-3 text-sm">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <div>{checkoutError}</div>
        </div>
      )}

      <form onSubmit={handleCheckoutAndPay} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {addresses.length > 0 && (
            <div className="glass-card p-5 space-y-3">
              <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-silver-300">
                Use Saved Address
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {addresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => selectSavedAddress(addr)}
                    className="text-left p-3.5 rounded-xl bg-obsidian-950 border border-white/10 hover:border-purple-electric/60 transition-colors text-xs space-y-1"
                  >
                    <div className="font-semibold text-white">{addr.full_name}</div>
                    <div className="text-silver-400 truncate">{addr.address_line1}</div>
                    <div className="text-silver-400">{addr.city}, {addr.state} - {addr.postal_code}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="glass-card p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-white">Shipping & Contact Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-silver-400 mb-1">Full Name</label>
                <input required value={form.shipping_full_name} onChange={(e) => setForm({ ...form, shipping_full_name: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="block text-xs text-silver-400 mb-1">Phone Number</label>
                <input required value={form.shipping_phone} onChange={(e) => setForm({ ...form, shipping_phone: e.target.value })} className="input-field" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-silver-400 mb-1">Email for Invoice & Updates</label>
                <input type="email" required value={form.shipping_email} onChange={(e) => setForm({ ...form, shipping_email: e.target.value })} className="input-field" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-silver-400 mb-1">Address Line 1</label>
                <input required value={form.shipping_address_line1} onChange={(e) => setForm({ ...form, shipping_address_line1: e.target.value })} className="input-field" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-silver-400 mb-1">Address Line 2 (Optional)</label>
                <input value={form.shipping_address_line2} onChange={(e) => setForm({ ...form, shipping_address_line2: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="block text-xs text-silver-400 mb-1">City</label>
                <input required value={form.shipping_city} onChange={(e) => setForm({ ...form, shipping_city: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="block text-xs text-silver-400 mb-1">State</label>
                <input required value={form.shipping_state} onChange={(e) => setForm({ ...form, shipping_state: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="block text-xs text-silver-400 mb-1">Postal Code</label>
                <input required value={form.shipping_postal_code} onChange={(e) => setForm({ ...form, shipping_postal_code: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="block text-xs text-silver-400 mb-1">Country</label>
                <input required value={form.shipping_country} onChange={(e) => setForm({ ...form, shipping_country: e.target.value })} className="input-field" />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-silver-400 mb-1">Delivery Instructions (Optional)</label>
                <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Gate code, preferred delivery slot, etc." className="input-field" />
              </div>
            </div>

            {isAuthenticated && (
              <label className="flex items-center gap-2 text-xs text-silver-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={form.save_address}
                  onChange={(e) => setForm({ ...form, save_address: e.target.checked })}
                  className="rounded border-white/20 bg-obsidian-800 text-purple-electric"
                />
                Save this delivery address to my profile
              </label>
            )}
          </div>
        </div>

        <div className="glass-card p-6 h-fit space-y-5">
          <h2 className="font-display text-xl font-bold text-white">Order Summary</h2>

          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {cart.items.map((item) => (
              <div key={item.id} className="flex justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="text-silver-100 truncate">{item.product_detail.name}</p>
                  <p className="text-xs text-silver-500">Qty: {item.quantity}</p>
                </div>
                <span className="font-mono text-silver-200 shrink-0">{formatINR(item.line_total)}</span>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-3 border-t border-white/10">
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="Coupon code"
              className="input-field font-mono text-xs uppercase"
            />
            <button type="button" onClick={handleValidateCoupon} className="btn-secondary text-xs shrink-0">
              <Tag className="w-3.5 h-3.5" /> Apply
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={giftCardCode}
              onChange={(e) => setGiftCardCode(e.target.value.toUpperCase())}
              placeholder="Gift card (EN-GIFT-...)"
              className="input-field font-mono text-xs uppercase"
            />
            <button
              type="button"
              onClick={async () => {
                if (!giftCardCode.trim()) return setAppliedGiftCard(null);
                try {
                  const res = await api.post('/engagement/gift-cards/validate/', { code: giftCardCode.trim() });
                  setAppliedGiftCard(res.data);
                  showToast(`Gift card ${res.data.code} applied!`);
                } catch (err) {
                  setAppliedGiftCard(null);
                  showToast(extractApiError(err, 'Invalid gift card.'), 'error');
                }
              }}
              className="btn-secondary text-xs shrink-0"
            >
              Redeem
            </button>
          </div>

          {isAuthenticated && loyaltyBalance > 0 && (
            <div className="p-3 rounded-xl bg-obsidian-950/75 border border-white/10 space-y-1.5 text-xs">
              <div className="flex justify-between text-silver-300">
                <span>Loyalty Points ({loyaltyBalance} avail.)</span>
                <button
                  type="button"
                  onClick={() => setRedeemPoints(redeemPoints > 0 ? 0 : loyaltyBalance)}
                  className="text-purple-glow hover:underline"
                >
                  {redeemPoints > 0 ? 'Remove' : 'Use Max'}
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2.5 pt-3 border-t border-white/10 text-sm">
            <div className="flex justify-between text-silver-300">
              <span>Subtotal</span>
              <span>{formatINR(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Discount ({appliedCoupon?.code})</span>
                <span>-{formatINR(discount)}</span>
              </div>
            )}
            {pointsApplied > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Loyalty Points ({pointsApplied} pts)</span>
                <span>-{formatINR(pointsApplied)}</span>
              </div>
            )}
            {giftCardDiscount > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Gift Card ({appliedGiftCard?.code})</span>
                <span>-{formatINR(giftCardDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-silver-300">
              <span>Shipping</span>
              <span>{shipping === 0 ? 'Free' : formatINR(shipping)}</span>
            </div>
            <div className="flex justify-between pt-3 border-t border-white/10 font-display text-lg font-bold text-white">
              <span>Payable Amount</span>
              <span>{formatINR(finalTotal)}</span>
            </div>
          </div>

          <button type="submit" disabled={processing} className="btn-primary w-full py-3.5 text-sm">
            <CreditCard className="w-4 h-4" />
            {processing ? 'Connecting to Razorpay...' : `Pay ${formatINR(finalTotal)} with Razorpay`}
          </button>

          <div className="text-[11px] text-silver-400 flex items-center justify-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-purple-glow" />
            Server-verified totals • Razorpay Test Mode Checkout
          </div>
          <div className="text-[11px] text-silver-500 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Stock is reserved and updated upon signature verification
          </div>
        </div>
      </form>
    </div>
  );
}
