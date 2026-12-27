import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Heart,
  Minus,
  Plus,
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
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { extractApiError, formatDate, formatINR } from '../utils/format';

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { addToCart, toggleWishlist, isInWishlist } = useCart();
  const { showToast } = useToast();

  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [zoomActive, setZoomActive] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);

  const [ratingInput, setRatingInput] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setQuantity(1);
    Promise.all([api.get(`/products/${slug}/`), api.get(`/reviews/product/${slug}/`)])
      .then(([prodRes, revRes]) => {
        if (!active) return;
        setProduct(prodRes.data);
        setReviews(revRes.data || []);
        const imgs = prodRes.data.images || [];
        setSelectedImage(imgs[0]?.image_url || prodRes.data.primary_image || null);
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
  }, [slug]);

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

  const outOfStock = product.stock_quantity <= 0;
  const hasDiscount = Number(product.discount_percent) > 0;
  const wishlisted = isInWishlist(product.id);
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

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-16">
      {/* Breadcrumb */}
      <nav className="text-xs text-silver-400 flex items-center gap-2">
        <Link to="/" className="hover:text-white">Home</Link>
        <span>/</span>
        <Link to={`/shop?category=${product.category_slug}`} className="hover:text-white">
          {product.category_name}
        </Link>
        <span>/</span>
        <span className="text-silver-200 truncate">{product.name}</span>
      </nav>

      {/* Main Product View */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
        {/* Gallery with Interactive Zoom */}
        <div className="space-y-4">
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
                    ? {
                        transform: 'scale(1.85)',
                        transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`,
                      }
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

          {product.images?.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {product.images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImage(img.image_url)}
                  className={`w-20 h-20 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                    selectedImage === img.image_url
                      ? 'border-purple-electric shadow-purple-soft'
                      : 'border-white/10 opacity-70 hover:opacity-100'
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
              <span className="text-silver-400 font-mono">SKU: {product.sku}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight">{product.name}</h1>

            <div className="flex items-center gap-3 pt-1">
              <div className="flex items-center gap-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`w-4 h-4 ${
                      i < Math.round(Number(product.rating_avg || 0))
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-silver-600'
                    }`}
                  />
                ))}
              </div>
              <span className="text-sm text-silver-300">
                {Number(product.rating_avg || 0).toFixed(1)} ({product.review_count} review{product.review_count === 1 ? '' : 's'})
              </span>
            </div>
          </div>

          {/* Pricing */}
          <div className="glass-panel p-5 space-y-2">
            <div className="flex items-baseline gap-3">
              <span className="font-display text-3xl font-bold text-white">{formatINR(product.discounted_price)}</span>
              {hasDiscount && (
                <>
                  <span className="text-lg text-silver-500 line-through">{formatINR(product.price)}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Save {Math.round(Number(product.discount_percent))}%
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-silver-400">Inclusive of all GST taxes • Official brand warranty included</p>
          </div>

          <p className="text-silver-300 leading-relaxed text-sm sm:text-base">{product.description}</p>

          {/* Stock Status */}
          <div className="flex items-center gap-2 text-sm">
            {outOfStock ? (
              <span className="text-rose-400 font-medium">Out of Stock — Check back soon</span>
            ) : product.is_low_stock ? (
              <span className="text-amber-300 font-medium flex items-center gap-1.5">
                <Zap className="w-4 h-4" /> Low Stock: Only {product.stock_quantity} unit(s) left
              </span>
            ) : (
              <span className="text-emerald-300 font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> In Stock ({product.stock_quantity} available)
              </span>
            )}
          </div>

          {/* Quantity & Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center rounded-xl bg-obsidian-900 border border-white/10">
                <button
                  type="button"
                  disabled={quantity <= 1 || outOfStock}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-3 text-silver-300 hover:text-white disabled:opacity-40"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 font-mono text-sm font-semibold text-white">{quantity}</span>
                <button
                  type="button"
                  disabled={quantity >= product.stock_quantity || outOfStock}
                  onClick={() => setQuantity((q) => Math.min(product.stock_quantity, q + 1))}
                  className="p-3 text-silver-300 hover:text-white disabled:opacity-40"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={() => addToCart(product, quantity)}
                className="btn-primary flex-1 py-3"
              >
                <ShoppingCart className="w-4 h-4" /> Add to Cart
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product)}
                className={`p-3 rounded-xl border transition-colors ${
                  wishlisted
                    ? 'bg-purple-electric/20 border-purple-electric text-purple-glow'
                    : 'bg-obsidian-900 border-white/10 text-silver-300 hover:text-white'
                }`}
                aria-label="Toggle wishlist"
              >
                <Heart className={`w-5 h-5 ${wishlisted ? 'fill-current' : ''}`} />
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
              <ShieldCheck className="w-4 h-4 text-purple-glow shrink-0" /> 7-day replacement guarantee
            </div>
          </div>
        </div>
      </div>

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
                    <button
                      key={num}
                      type="button"
                      onClick={() => setRatingInput(num)}
                      className="p-1"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          num <= ratingInput ? 'fill-amber-400 text-amber-400' : 'text-silver-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                required
                placeholder="Review headline"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                className="input-field"
              />
              <textarea
                required
                rows={4}
                placeholder="Share your experience with build quality, battery, or performance..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="input-field"
              />
              <button type="submit" disabled={submittingReview} className="btn-primary w-full">
                {submittingReview ? 'Publishing...' : 'Submit Review'}
              </button>
            </form>
          ) : (
            <div className="space-y-3 text-sm text-silver-400">
              <p>Sign in to share your verified review for this product.</p>
              <Link to="/login" className="btn-secondary w-full">
                Sign In to Review
              </Link>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-4">
          <h3 className="font-display text-xl font-bold text-white">Customer Reviews ({reviews.length})</h3>
          {reviews.length === 0 ? (
            <div className="glass-panel p-8 text-center text-silver-400 text-sm">
              No reviews yet. Be the first to review this hardware!
            </div>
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
                    <button
                      type="button"
                      onClick={() => handleDeleteReview(rev.id)}
                      className="text-silver-500 hover:text-rose-400 p-1"
                      title="Delete review"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-sm text-silver-300">{rev.comment}</p>
                <div className="text-xs text-silver-500 flex items-center gap-3">
                  <span>{rev.user_name}</span>
                  <span>•</span>
                  <span>{formatDate(rev.created_at)}</span>
                  {rev.is_verified_purchase && (
                    <span className="text-emerald-400 font-medium">Verified Purchase</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Related Products */}
      {product.related_products?.length > 0 && (
        <section className="space-y-6">
          <h2 className="font-display text-2xl font-bold text-white">Related Hardware</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {product.related_products.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
