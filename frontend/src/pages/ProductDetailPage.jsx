import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Bell,
  CheckCircle2,
  Heart,
  HelpCircle,
  Minus,
  Plus,
  Rotate3d,
  Scale,
  Send,
  ShieldCheck,
  ShoppingCart,
  Star,
  Trash2,
  Truck,
  Zap,
  ZoomIn,
} from 'lucide-react';
import api from '../api/client';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { ProductCard } from '../components/ProductCard';
import { ProductViewer360 } from '../components/ProductViewer360';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCompare } from '../context/CompareContext';
import { useToast } from '../context/ToastContext';
import { extractApiError, formatDate, formatINR } from '../utils/format';

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { addToCart, toggleWishlist, isInWishlist } = useCart();
  const { isInCompare, toggleCompare } = useCompare();
  const { showToast } = useToast();

  const [product, setProduct] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [viewMode, setViewMode] = useState('gallery'); // 'gallery' | '360'
  const [zoomActive, setZoomActive] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);

  const [ratingInput, setRatingInput] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [questionText, setQuestionText] = useState('');
  const [answerDrafts, setAnswerDrafts] = useState({});
  const [alertEmail, setAlertEmail] = useState('');
  const [alertType, setAlertType] = useState('PRICE_DROP');
  const [emiPlans, setEmiPlans] = useState([]);
  const [emiOpen, setEmiOpen] = useState(false);
  const [pincode, setPincode] = useState('');
  const [pinResult, setPinResult] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setQuantity(1);
    setViewMode('gallery');
    setPinResult(null);
    Promise.all([
      api.get(`/products/${slug}/`),
      api.get(`/reviews/product/${slug}/`),
      api.get(`/products/${slug}/questions/`),
      api.get(`/products/${slug}/emi/`),
    ])
      .then(([prodRes, revRes, qRes, emiRes]) => {
        if (!active) return;
        const p = prodRes.data;
        setProduct(p);
        setSelectedVariant(p.variants?.[0] || null);
        setReviews(revRes.data || []);
        setQuestions(qRes.data || []);
        setEmiPlans(emiRes.data?.plans || []);
        const imgs = p.images || [];
        setSelectedImage(imgs[0]?.image_url || p.primary_image || null);

        // Record recently viewed
        try {
          const prev = JSON.parse(localStorage.getItem('electronova_recently_viewed') || '[]');
          const updated = [p, ...prev.filter((item) => item.slug !== p.slug)].slice(0, 8);
          localStorage.setItem('electronova_recently_viewed', JSON.stringify(updated));
        } catch {
          // Ignore storage error
        }
        if (isAuthenticated) {
          api.post('/products/recently-viewed/', { slug: p.slug }).catch(() => {});
        }
      })
      .catch(() => {
        if (active) setProduct(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, isAuthenticated]);

  if (loading) return <LoadingSpinner label="Loading hardware specifications..." />;

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-white">Product Not Found</h1>
        <Link to="/shop" className="btn-primary inline-flex">
          Back to Catalog
        </Link>
      </div>
    );
  }

  const activePrice = selectedVariant ? selectedVariant.effective_price : product.discounted_price;
  const activeStock = selectedVariant ? selectedVariant.stock_quantity : product.stock_quantity;
  const activeSku = selectedVariant ? selectedVariant.sku : product.sku;
  const isPreorder = Boolean(product.is_preorder);
  const maxSelectableQty = isPreorder ? (product.preorder_limit || 10) : activeStock;
  const outOfStock = !isPreorder && activeStock <= 0;
  const hasDiscount = Number(product.discount_percent) > 0;
  const wishlisted = isInWishlist(product.id);
  const compared = isInCompare(product.slug);
  const specs = Object.entries(product.specifications || {});

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomPos({ x, y });
  };

  const handleBuyNow = async () => {
    const ok = await addToCart(product, quantity);
    if (ok) {
      navigate('/checkout');
    }
  };

  const handleAddFrequentlyBought = async () => {
    await addToCart(product, 1);
    for (const acc of product.frequently_bought_together || []) {
      await addToCart(acc, 1);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await api.post(`/reviews/product/${slug}/`, {
        rating: ratingInput,
        title: reviewTitle,
        comment: reviewComment,
      });
      setReviews([res.data, ...reviews]);
      setReviewTitle('');
      setReviewComment('');
      showToast('Thank you! Your review has been published.');
      const prodRes = await api.get(`/products/${slug}/`);
      setProduct(prodRes.data);
    } catch (err) {
      showToast(extractApiError(err, 'Could not submit review.'), 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    try {
      await api.delete(`/reviews/${reviewId}/`);
      setReviews(reviews.filter((r) => r.id !== reviewId));
      showToast('Review deleted.', 'info');
      const prodRes = await api.get(`/products/${slug}/`);
      setProduct(prodRes.data);
    } catch (err) {
      showToast(extractApiError(err, 'Unable to delete review.'), 'error');
    }
  };

  const handleAskQuestion = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    if (!questionText.trim()) return;
    try {
      const res = await api.post(`/products/${slug}/questions/`, { question: questionText.trim() });
      setQuestions([res.data, ...questions]);
      setQuestionText('');
      showToast('Question posted!');
    } catch (err) {
      showToast(extractApiError(err, 'Could not post question.'), 'error');
    }
  };

  const handlePostAnswer = async (questionId) => {
    const answer = (answerDrafts[questionId] || '').trim();
    if (!answer) return;
    try {
      const res = await api.post(`/products/questions/${questionId}/answer/`, { answer });
      setQuestions((prev) =>
        prev.map((q) => (q.id === questionId ? { ...q, answers: [...q.answers, res.data] } : q))
      );
      setAnswerDrafts((prev) => ({ ...prev, [questionId]: '' }));
      showToast('Answer submitted.');
    } catch (err) {
      showToast(extractApiError(err, 'Could not submit answer.'), 'error');
    }
  };

  const handleSubscribeAlert = async (e) => {
    e.preventDefault();
    const targetEmail = (alertEmail || user?.email || '').trim();
    if (!targetEmail) {
      showToast('Please enter an email address for alerts.', 'error');
      return;
    }
    try {
      await api.post(`/products/${slug}/alerts/`, {
        email: targetEmail,
        alert_type: outOfStock ? 'BACK_IN_STOCK' : alertType,
      });
      setAlertEmail('');
      showToast('Alert saved! We will notify you when this condition triggers.');
    } catch (err) {
      showToast(extractApiError(err, 'Failed to register alert.'), 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-16">
      <nav className="text-xs text-silver-400 flex items-center gap-2">
        <Link to="/" className="hover:text-white">Home</Link>
        <span>/</span>
        <Link to={`/shop?category=${product.category_slug}`} className="hover:text-white">{product.category_name}</Link>
        <span>/</span>
        <span className="text-silver-200 truncate">{product.name}</span>
      </nav>

      {/* Main Product View */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
        <div className="space-y-4">
          {/* Gallery vs 360° Mode Switcher */}
          <div className="flex items-center justify-between">
            <div className="inline-flex rounded-xl bg-obsidian-900 border border-white/10 p-1 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${viewMode === 'gallery' ? 'bg-purple-electric text-white' : 'text-silver-400 hover:text-white'}`}
              >
                Studio Gallery
              </button>
              <button
                type="button"
                onClick={() => setViewMode('360')}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors ${viewMode === '360' ? 'bg-purple-electric text-white' : 'text-silver-400 hover:text-white'}`}
              >
                <Rotate3d className="w-3.5 h-3.5" /> 360° Interactive View
              </button>
            </div>
          </div>

          {viewMode === '360' ? (
            <div className="aspect-square rounded-2xl overflow-hidden border border-white/10">
              <ProductViewer360
                categorySlug={product.category_slug}
                accentColor={selectedVariant?.color_hex || '#8B5CF6'}
                fallbackImage={selectedImage}
                productName={product.name}
              />
            </div>
          ) : (
            <div
              onMouseEnter={() => setZoomActive(true)}
              onMouseLeave={() => setZoomActive(false)}
              onMouseMove={handleMouseMove}
              className="relative aspect-square rounded-2xl overflow-hidden bg-obsidian-900 border border-white/10 cursor-zoom-in"
            >
              {selectedImage ? (
                <img
                  src={selectedImage}
                  alt={product.name}
                  style={
                    zoomActive
                      ? { transform: 'scale(1.85)', transformOrigin: `${zoomPos.x}% ${zoomPos.y}%` }
                      : undefined
                  }
                  className="w-full h-full object-cover transition-transform duration-150"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-silver-500">No Image</div>
              )}
              <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-obsidian-950/80 border border-white/10 text-[11px] text-silver-300 flex items-center gap-1 pointer-events-none">
                <ZoomIn className="w-3.5 h-3.5 text-purple-glow" /> Hover to zoom
              </div>
            </div>
          )}

          {product.images?.length > 1 && viewMode === 'gallery' && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {product.images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImage(img.image_url)}
                  className={`w-20 h-20 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                    selectedImage === img.image_url ? 'border-purple-electric shadow-purple-soft' : 'border-white/10 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img.image_url} alt={img.alt_text || product.name} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details & Purchase Box */}
        <div className="space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-3 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-purple-electric/15 text-purple-glow border border-purple-electric/35 font-semibold uppercase">
                {product.brand_name}
              </span>
              <span className="text-silver-400 font-mono">SKU: {activeSku}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight">{product.name}</h1>

            <div className="flex items-center gap-3 pt-1">
              <div className="flex items-center gap-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`w-4 h-4 ${i < Math.round(Number(product.rating_avg || 0)) ? 'fill-amber-400 text-amber-400' : 'text-silver-600'}`}
                  />
                ))}
              </div>
              <span className="text-sm text-silver-300">
                {Number(product.rating_avg || 0).toFixed(1)} ({product.review_count} review{product.review_count === 1 ? '' : 's'})
              </span>
            </div>
          </div>

          <div className="glass-panel p-5 space-y-2">
            <div className="flex items-baseline gap-3">
              <span className="font-display text-3xl font-bold text-white">{formatINR(activePrice)}</span>
              {hasDiscount && !selectedVariant && (
                <>
                  <span className="text-lg text-silver-500 line-through">{formatINR(product.price)}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Save {Math.round(Number(product.discount_percent))}%
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-silver-400">Inclusive of all GST taxes • {product.warranty_details}</p>
          </div>

          {/* Variants Selector */}
          {product.variants?.length > 0 && (
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-silver-400">Select Configuration / Finish</label>
              <div className="flex flex-wrap gap-2.5">
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariant(v)}
                    className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-2 transition-all ${
                      selectedVariant?.id === v.id
                        ? 'bg-purple-electric/20 border-purple-electric text-white'
                        : 'bg-obsidian-900 border-white/10 text-silver-300 hover:border-white/30'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full border border-white/30" style={{ backgroundColor: v.color_hex }} />
                    <span>{v.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="text-silver-300 leading-relaxed text-sm sm:text-base">{product.description}</p>

          <div className="flex items-center gap-2 text-sm">
            {isPreorder ? (
              <span className="text-amber-300 font-medium flex items-center gap-1.5">
                <Zap className="w-4 h-4" /> Pre-Order Open {product.release_date ? `• Ships ${formatDate(product.release_date)}` : ''}
              </span>
            ) : outOfStock ? (
              <span className="text-rose-400 font-medium">Out of Stock — Subscribe for restock alert below</span>
            ) : activeStock <= product.low_stock_threshold ? (
              <span className="text-amber-300 font-medium flex items-center gap-1.5">
                <Zap className="w-4 h-4" /> Low Stock: Only {activeStock} unit(s) left
              </span>
            ) : (
              <span className="text-emerald-300 font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> In Stock ({activeStock} available)
              </span>
            )}
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center rounded-xl bg-obsidian-900 border border-white/10">
                <button
                  type="button"
                  disabled={quantity <= 1 || outOfStock}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-3 text-silver-300 hover:text-white disabled:opacity-40"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 font-mono text-sm font-semibold text-white">{quantity}</span>
                <button
                  type="button"
                  disabled={quantity >= maxSelectableQty || outOfStock}
                  onClick={() => setQuantity((q) => Math.min(maxSelectableQty, q + 1))}
                  className="p-3 text-silver-300 hover:text-white disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button type="button" disabled={outOfStock} onClick={() => addToCart(product, quantity)} className="btn-primary flex-1 py-3">
                <ShoppingCart className="w-4 h-4" /> {isPreorder ? 'Reserve Pre-Order' : 'Add to Cart'}
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product)}
                className={`p-3 rounded-xl border transition-colors ${
                  wishlisted ? 'bg-purple-electric/20 border-purple-electric text-purple-glow' : 'bg-obsidian-900 border-white/10 text-silver-300 hover:text-white'
                }`}
                aria-label="Toggle wishlist"
              >
                <Heart className={`w-5 h-5 ${wishlisted ? 'fill-current' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => toggleCompare(product)}
                className={`p-3 rounded-xl border transition-colors ${
                  compared ? 'bg-purple-electric/20 border-purple-electric text-purple-glow' : 'bg-obsidian-900 border-white/10 text-silver-300 hover:text-white'
                }`}
                aria-label="Compare specs"
                title="Compare specs"
              >
                <Scale className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              disabled={outOfStock}
              onClick={handleBuyNow}
              className="btn-secondary w-full py-3 border-purple-electric/40 text-purple-glow hover:text-white"
            >
              Buy Now with Razorpay Checkout
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 text-xs text-silver-400">
            <div className="flex items-center gap-2 p-3 rounded-xl bg-obsidian-900/50 border border-white/5">
              <Truck className="w-4 h-4 text-purple-glow shrink-0" /> Free shipping over ₹5,000
            </div>
            <div className="flex items-center gap-2 p-3 rounded-xl bg-obsidian-900/50 border border-white/5">
              <ShieldCheck className="w-4 h-4 text-purple-glow shrink-0" /> {product.warranty_months} Months Warranty
            </div>
          </div>

          {/* EMI Calculator */}
          {emiPlans.length > 0 && (
            <div className="glass-panel p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">
                  No-Cost EMI starts at {formatINR(emiPlans[1]?.monthly_emi || emiPlans[0]?.monthly_emi)}/mo
                </span>
                <button type="button" onClick={() => setEmiOpen((o) => !o)} className="text-purple-glow hover:underline">
                  {emiOpen ? 'Hide EMI Plans' : 'View EMI Plans'}
                </button>
              </div>
              {emiOpen && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  {emiPlans.map((plan) => (
                    <div key={plan.months} className="p-2.5 rounded-lg bg-obsidian-950/75 border border-white/10 text-[11px] space-y-0.5">
                      <div className="font-semibold text-white">{plan.months} Months</div>
                      <div className="font-mono text-purple-glow">{formatINR(plan.monthly_emi)}/mo</div>
                      <div className="text-silver-400">{plan.is_no_cost ? '0% No-Cost' : `${plan.annual_interest_percent}% p.a.`}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PIN Code Delivery Checker */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await api.get(`/engagement/delivery-check/?pincode=${encodeURIComponent(pincode.trim())}`);
                setPinResult(res.data);
              } catch (err) {
                showToast(extractApiError(err, 'Invalid PIN code.'), 'error');
              }
            }}
            className="glass-panel p-4 space-y-2"
          >
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-purple-glow" /> Check Delivery & PIN Code Serviceability
            </div>
            <div className="flex gap-2">
              <input
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                maxLength={6}
                placeholder="Enter 6-digit PIN (e.g. 560038)"
                className="input-field text-xs font-mono flex-1"
              />
              <button type="submit" className="btn-secondary text-xs shrink-0">Check</button>
            </div>
            {pinResult && (
              <p className={`text-xs ${pinResult.serviceable ? 'text-emerald-300' : 'text-rose-400'}`}>
                {pinResult.serviceable
                  ? `Deliverable to ${pinResult.city} in ~${pinResult.estimated_days} days (${formatDate(pinResult.estimated_delivery)}) • ${pinResult.express_available ? 'Express Available' : 'Standard'} • ${pinResult.cod_available ? 'COD Available' : 'Prepaid Only'}`
                  : pinResult.detail}
              </p>
            )}
          </form>

          {/* Back-in-Stock / Price-Drop Alert Box */}
          <form onSubmit={handleSubscribeAlert} className="glass-panel p-4 space-y-2.5">
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-purple-glow" />
              {outOfStock ? 'Notify Me When Back in Stock' : 'Get Price-Drop & Availability Alerts'}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              {!outOfStock && (
                <select value={alertType} onChange={(e) => setAlertType(e.target.value)} className="input-field text-xs sm:w-44">
                  <option value="PRICE_DROP">Price Drop Alert</option>
                  <option value="BACK_IN_STOCK">Restock Alert</option>
                </select>
              )}
              <input
                type="email"
                value={alertEmail || user?.email || ''}
                onChange={(e) => setAlertEmail(e.target.value)}
                placeholder="Email for alerts"
                className="input-field text-xs flex-1"
              />
              <button type="submit" className="btn-secondary text-xs shrink-0">Notify Me</button>
            </div>
          </form>
        </div>
      </div>

      {/* Frequently Bought Together */}
      {product.frequently_bought_together?.length > 0 && (
        <section className="glass-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-white">Frequently Bought Together</h2>
              <p className="text-xs text-silver-400">Pair with essential ElectroNova accessories</p>
            </div>
            <button type="button" onClick={handleAddFrequentlyBought} className="btn-primary text-xs">
              <ShoppingCart className="w-3.5 h-3.5" /> Add All to Cart
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[product, ...product.frequently_bought_together].map((item) => (
              <Link
                key={item.id}
                to={`/product/${item.slug}`}
                className="p-3.5 rounded-xl bg-obsidian-950/70 border border-white/10 hover:border-purple-electric/45 flex items-center gap-3"
              >
                {item.primary_image && (
                  <img src={item.primary_image} alt={item.name} className="w-14 h-14 rounded-lg object-cover shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white truncate">{item.name}</div>
                  <div className="text-xs font-mono text-purple-glow">{formatINR(item.discounted_price)}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Technical Specifications */}
      {specs.length > 0 && (
        <section className="glass-card p-6 sm:p-8">
          <h2 className="font-display text-2xl font-bold text-white mb-6">Technical Specifications</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
            {specs.map(([key, value]) => (
              <div key={key} className="flex justify-between gap-4 py-3 border-b border-white/10 text-sm">
                <span className="text-silver-400 font-medium">{key}</span>
                <span className="text-silver-100 text-right font-mono">{String(value)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Customer Reviews */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="glass-card p-6 space-y-4 h-fit">
          <h3 className="font-display text-xl font-bold text-white">Write a Review</h3>
          {isAuthenticated ? (
            <form onSubmit={handleSubmitReview} className="space-y-4">
              <div>
                <label className="block text-xs text-silver-400 mb-1.5">Rating</label>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button key={num} type="button" onClick={() => setRatingInput(num)} className="p-1">
                      <Star className={`w-5 h-5 ${num <= ratingInput ? 'fill-amber-400 text-amber-400' : 'text-silver-600'}`} />
                    </button>
                  ))}
                </div>
              </div>
              <input required placeholder="Review headline" value={reviewTitle} onChange={(e) => setReviewTitle(e.target.value)} className="input-field" />
              <textarea required rows={4} placeholder="Share your experience..." value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} className="input-field" />
              <button type="submit" disabled={submittingReview} className="btn-primary w-full">
                {submittingReview ? 'Publishing...' : 'Submit Review'}
              </button>
            </form>
          ) : (
            <div className="space-y-3 text-sm text-silver-400">
              <p>Sign in to share your verified review for this product.</p>
              <Link to="/login" className="btn-secondary w-full">Sign In to Review</Link>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-4">
          <h3 className="font-display text-xl font-bold text-white">Customer Reviews ({reviews.length})</h3>
          {reviews.length === 0 ? (
            <div className="glass-panel p-8 text-center text-silver-400 text-sm">No reviews yet.</div>
          ) : (
            reviews.map((rev) => (
              <div key={rev.id} className="glass-panel p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex gap-0.5">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      ))}
                    </div>
                    <span className="font-semibold text-white text-sm">{rev.title}</span>
                  </div>
                  {(user?.id === rev.user || user?.is_store_owner) && (
                    <button type="button" onClick={() => handleDeleteReview(rev.id)} className="text-silver-500 hover:text-rose-400 p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-sm text-silver-300">{rev.comment}</p>
                <div className="text-xs text-silver-500 flex items-center gap-3">
                  <span>{rev.user_name}</span>
                  <span>•</span>
                  <span>{formatDate(rev.created_at)}</span>
                  {rev.is_verified_purchase && <span className="text-emerald-400 font-medium">Verified Purchase</span>}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Customer Questions & Answers */}
      <section className="glass-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-purple-glow" /> Customer Questions & Answers ({questions.length})
          </h2>
        </div>

        <form onSubmit={handleAskQuestion} className="flex gap-3">
          <input
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder={isAuthenticated ? 'Ask a technical or warranty question about this product...' : 'Sign in to ask a question'}
            className="input-field flex-1"
          />
          <button type="submit" className="btn-primary shrink-0 text-xs">
            <Send className="w-3.5 h-3.5" /> Ask Question
          </button>
        </form>

        <div className="space-y-4">
          {questions.map((q) => (
            <div key={q.id} className="p-4 rounded-xl bg-obsidian-950/70 border border-white/10 space-y-3">
              <div>
                <div className="text-sm font-semibold text-white">Q: {q.question}</div>
                <div className="text-[11px] text-silver-500 mt-0.5">Asked by {q.user_name} • {formatDate(q.created_at)}</div>
              </div>
              {q.answers.map((a) => (
                <div key={a.id} className="pl-4 border-l-2 border-purple-electric/50 text-sm text-silver-200 space-y-0.5">
                  <p>A: {a.answer}</p>
                  <div className="text-[11px] text-silver-400">
                    {a.user_name} {a.is_official && <span className="ml-1 text-purple-glow font-semibold">• Official ElectroNova</span>}
                  </div>
                </div>
              ))}
              {isAuthenticated && (
                <div className="flex gap-2 pt-1">
                  <input
                    value={answerDrafts[q.id] || ''}
                    onChange={(e) => setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder="Write an answer..."
                    className="input-field text-xs py-1.5"
                  />
                  <button type="button" onClick={() => handlePostAnswer(q.id)} className="btn-secondary text-xs py-1.5 px-3 shrink-0">
                    Answer
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {product.related_products?.length > 0 && (
        <section className="space-y-6">
          <h2 className="font-display text-2xl font-bold text-white">Related Hardware</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {product.related_products.map((rel) => <ProductCard key={rel.id} product={rel} />)}
          </div>
        </section>
      )}
    </div>
  );
}
