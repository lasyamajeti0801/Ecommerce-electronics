import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2 } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { extractApiError, formatINR } from '../utils/format';

export function CartPage() {
  const { cart, updateCartQuantity, removeFromCart } = useCart();
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const subtotal = Number(cart.subtotal || 0);
  const discount = appliedCoupon ? Number(appliedCoupon.discount_amount) : 0;
  const afterDiscount = Math.max(0, subtotal - discount);
  const shipping = afterDiscount === 0 ? 0 : afterDiscount >= 5000 ? 0 : 199;
  const total = afterDiscount + shipping;

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    if (!isAuthenticated) {
      showToast('Please sign in to validate coupon codes.', 'info');
      return;
    }
    setValidatingCoupon(true);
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
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleProceedToCheckout = () => {
    if (!isAuthenticated) {
      showToast('Sign in to complete your checkout.', 'info');
      navigate('/login', { state: { from: { pathname: '/checkout' } } });
      return;
    }
    navigate('/checkout', { state: { couponCode: appliedCoupon?.code || '' } });
  };

  if (!cart.items || cart.items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-purple-electric/15 border border-purple-electric/30 flex items-center justify-center mx-auto text-purple-glow">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <h1 className="font-display text-3xl font-bold text-white">Your Cart is Empty</h1>
        <p className="text-silver-400 text-sm">Explore ElectroNova flagship phones, laptops, audio, and accessories.</p>
        <Link to="/shop" className="btn-primary inline-flex">
          Browse Store <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-display text-3xl font-bold text-white mb-8">Shopping Cart ({cart.item_count})</h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Items */}
        <div className="lg:col-span-2 space-y-4">
          {cart.items.map((item) => {
            const p = item.product_detail;
            return (
              <div key={item.id} className="glass-card p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-center">
                <Link
                  to={`/product/${p.slug}`}
                  className="w-24 h-24 rounded-xl overflow-hidden bg-obsidian-950 border border-white/10 shrink-0"
                >
                  {p.primary_image && (
                    <img src={p.primary_image} alt={p.name} className="w-full h-full object-cover" />
                  )}
                </Link>

                <div className="flex-1 min-w-0 space-y-1 text-center sm:text-left">
                  <div className="text-xs text-purple-glow font-medium uppercase">{p.brand_name}</div>
                  <Link
                    to={`/product/${p.slug}`}
                    className="font-display font-semibold text-white hover:text-purple-glow transition-colors block truncate"
                  >
                    {p.name}
                  </Link>
                  <div className="text-sm text-silver-300">{formatINR(p.discounted_price)} each</div>
                  <div className="text-xs text-silver-500">{p.stock_quantity} in stock</div>
                </div>

                <div className="flex items-center gap-4">
                  <div className="inline-flex items-center rounded-xl bg-obsidian-950 border border-white/10">
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(item.id, p.id, item.quantity - 1)}
                      className="p-2 text-silver-300 hover:text-white"
                      aria-label="Decrease"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 font-mono text-sm text-white">{item.quantity}</span>
                    <button
                      type="button"
                      disabled={item.quantity >= p.stock_quantity}
                      onClick={() => updateCartQuantity(item.id, p.id, item.quantity + 1)}
                      className="p-2 text-silver-300 hover:text-white disabled:opacity-40"
                      aria-label="Increase"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-right min-w-[90px]">
                    <div className="font-display font-bold text-white">{formatINR(item.line_total)}</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeFromCart(item.id)}
                    className="p-2 text-silver-400 hover:text-rose-400 transition-colors"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}

          <Link to="/shop" className="btn-secondary inline-flex">
            Continue Shopping
          </Link>
        </div>

        {/* Summary */}
        <div className="glass-card p-6 h-fit space-y-6">
          <h2 className="font-display text-xl font-bold text-white">Order Summary</h2>

          <form onSubmit={handleApplyCoupon} className="space-y-2">
            <label className="text-xs text-silver-400 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-purple-glow" /> Promo Code (e.g. NOVA10, WELCOME500)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="ENTER CODE"
                className="input-field font-mono uppercase"
              />
              <button type="submit" disabled={validatingCoupon} className="btn-secondary shrink-0">
                Apply
              </button>
            </div>
            {appliedCoupon && (
              <p className="text-xs text-emerald-400">
                Applied {appliedCoupon.code}: -{formatINR(appliedCoupon.discount_amount)}
              </p>
            )}
          </form>

          <div className="space-y-3 pt-4 border-t border-white/10 text-sm">
            <div className="flex justify-between text-silver-300">
              <span>Subtotal</span>
              <span>{formatINR(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-400">
                <span>Coupon Discount</span>
                <span>-{formatINR(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-silver-300">
              <span>Shipping</span>
              <span>{shipping === 0 ? 'Free' : formatINR(shipping)}</span>
            </div>
            <div className="flex justify-between pt-3 border-t border-white/10 text-base font-display font-bold text-white">
              <span>Estimated Total</span>
              <span>{formatINR(total)}</span>
            </div>
          </div>

          <button type="button" onClick={handleProceedToCheckout} className="btn-primary w-full py-3">
            Proceed to Checkout <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
