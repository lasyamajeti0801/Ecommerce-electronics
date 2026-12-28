import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Camera,
  Cpu,
  Gamepad2,
  Headphones,
  Laptop,
  Layers,
  Mail,
  Monitor,
  Shield,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Star,
  Tablet,
  Tag,
  Watch,
  Zap,
} from 'lucide-react';
import api from '../api/client';
import { HeroScene3D } from '../components/HeroScene3D';
import { ProductCard } from '../components/ProductCard';
import { ProductCardSkeleton } from '../components/LoadingSpinner';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { extractApiError, formatINR } from '../utils/format';

const CATEGORY_ICONS = {
  Smartphone,
  Laptop,
  Headphones,
  Watch,
  Tablet,
  Camera,
  Gamepad2,
  Monitor,
  Cpu,
};

function ProductSection({ title, subtitle, products, loading, viewAllLink }) {
  if (!loading && (!products || products.length === 0)) return null;
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">{title}</h2>
          {subtitle && <p className="text-sm text-silver-400 mt-1">{subtitle}</p>}
        </div>
        {viewAllLink && (
          <Link
            to={viewAllLink}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-purple-glow hover:text-white transition-colors"
          >
            View all <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)
          : products.slice(0, 4).map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </section>
  );
}

export function HomePage() {
  const { isAuthenticated } = useAuth();
  const { addToCart, fetchCartAndWishlist } = useCart();
  const { showToast } = useToast();

  const [categories, setCategories] = useState([]);
  const [trending, setTrending] = useState([]);
  const [bestsellers, setBestsellers] = useState([]);
  const [latest, setLatest] = useState([]);
  const [offers, setOffers] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [bundles, setBundles] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submittingNews, setSubmittingNews] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadHomeData() {
      try {
        const requests = [
          api.get('/categories/'),
          api.get('/products/?trending=true'),
          api.get('/products/?bestseller=true'),
          api.get('/products/?ordering=-created_at'),
          api.get('/products/?on_sale=true'),
          api.get('/products/recommendations/'),
          api.get('/products/bundles/'),
          api.get('/reviews/featured/'),
          api.get('/coupons/active/'),
        ];
        const [catRes, trendRes, bestRes, latestRes, offerRes, recRes, bunRes, revRes, coupRes] = await Promise.all(requests);
        if (!active) return;
        setCategories(catRes.data);
        setTrending(trendRes.data.results || []);
        setBestsellers(bestRes.data.results || []);
        setLatest(latestRes.data.results || []);
        setOffers(offerRes.data.results || []);
        setRecommended(recRes.data || []);
        setBundles(bunRes.data || []);
        setReviews(revRes.data || []);
        setCoupons(coupRes.data || []);

        if (isAuthenticated) {
          api.get('/products/recently-viewed/').then((r) => active && setRecentlyViewed(r.data || [])).catch(() => {});
        } else {
          try {
            const localRv = JSON.parse(localStorage.getItem('electronova_recently_viewed') || '[]');
            setRecentlyViewed(localRv);
          } catch {
            setRecentlyViewed([]);
          }
        }
      } catch {
        // Silently degrade if backend unreachable
      } finally {
        if (active) setLoading(false);
      }
    }
    loadHomeData();
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const handleAddBundle = async (bundle) => {
    if (isAuthenticated) {
      try {
        await api.post(`/products/bundles/${bundle.slug}/add-to-cart/`);
        await fetchCartAndWishlist();
        showToast(`${bundle.name} items added to your cart!`);
      } catch (err) {
        showToast(extractApiError(err, 'Could not add bundle to cart.'), 'error');
      }
      return;
    }
    for (const bi of bundle.items) {
      await addToCart(bi.product_detail, bi.quantity);
    }
  };

  const handleNewsletter = async (e) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubmittingNews(true);
    try {
      const res = await api.post('/auth/newsletter/', { email: newsletterEmail.trim() });
      showToast(res.data.detail || 'Subscribed successfully!');
      setNewsletterEmail('');
    } catch (err) {
      showToast(extractApiError(err, 'Could not subscribe.'), 'error');
    } finally {
      setSubmittingNews(false);
    }
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(139,92,246,0.18),transparent_55%)] pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-purple-electric/15 border border-purple-electric/35 text-xs font-medium text-purple-glow">
              <Sparkles className="w-3.5 h-3.5" />
              Next-Generation Flagship Electronics
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-[1.08] tracking-tight">
              Precision Hardware.{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-purple-glow via-purple-electric to-silver-200">
                Engineered Beyond.
              </span>
            </h1>

            <p className="text-silver-300 text-base sm:text-lg max-w-xl leading-relaxed">
              Discover flagship smartphones, M4 workstations, reference ANC audio, and pro camera gear curated for peak performance and reliability.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link to="/shop" className="btn-primary px-7 py-3 text-sm">
                Explore Store <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/compare" className="btn-secondary px-7 py-3 text-sm">
                Compare Specs
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/10 max-w-md">
              <div>
                <div className="font-display text-xl font-bold text-white">32+</div>
                <div className="text-xs text-silver-400">Flagship SKUs</div>
              </div>
              <div>
                <div className="font-display text-xl font-bold text-white">100%</div>
                <div className="text-xs text-silver-400">Genuine Warranty</div>
              </div>
              <div>
                <div className="font-display text-xl font-bold text-white">24h</div>
                <div className="text-xs text-silver-400">Express Dispatch</div>
              </div>
            </div>
          </motion.div>

          <div className="relative">
            <HeroScene3D />
          </div>
        </div>
      </section>

      {/* Flagship Banner + Promo Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <div className="glass-card p-6 sm:p-8 relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border-purple-electric/30">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-purple-glow">
              <Zap className="w-4 h-4" /> ElectroNova Seasonal Vault
            </div>
            <h3 className="font-display text-2xl font-bold text-white">
              Save up to 18% on Studio Audio, Creator Laptops & Pro Accessories
            </h3>
            <p className="text-sm text-silver-300">
              Complimentary insured shipping on every order above ₹5,000. Apply verified promo codes directly at checkout.
            </p>
          </div>
          {coupons.length > 0 && (
            <div className="flex flex-wrap gap-2.5 shrink-0">
              {coupons.slice(0, 2).map((c) => (
                <div
                  key={c.id}
                  className="px-4 py-2.5 rounded-xl bg-obsidian-950/90 border border-purple-electric/40 text-left"
                >
                  <div className="flex items-center gap-1.5 text-xs text-purple-glow font-mono font-bold">
                    <Tag className="w-3.5 h-3.5" /> {c.code}
                  </div>
                  <div className="text-[11px] text-silver-400 mt-0.5">{c.description}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Featured Categories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex items-end justify-between mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">Browse by Category</h2>
            <p className="text-sm text-silver-400 mt-1">Eight curated hardware divisions built for modern workflows</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {categories.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.icon_name] || Cpu;
            return (
              <Link
                key={cat.id}
                to={`/shop?category=${cat.slug}`}
                className="group glass-panel p-5 hover:border-purple-electric/50 hover:bg-obsidian-800/80 transition-all duration-200 flex flex-col justify-between gap-4"
              >
                <div className="w-11 h-11 rounded-xl bg-purple-electric/15 border border-purple-electric/30 flex items-center justify-center text-purple-glow group-hover:scale-110 transition-transform">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-semibold text-white group-hover:text-purple-glow transition-colors">
                    {cat.name}
                  </h3>
                  <p className="text-xs text-silver-400 mt-1">{cat.product_count} products</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <ProductSection
        title="Trending Now"
        subtitle="Most sought-after releases across ElectroNova this week"
        products={trending}
        loading={loading}
        viewAllLink="/shop?trending=true"
      />

      {/* Curated Product Bundles */}
      {bundles.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white flex items-center gap-2.5">
              <Layers className="w-6 h-6 text-purple-glow" /> Curated Hardware Bundles
            </h2>
            <p className="text-sm text-silver-400 mt-1">Complete studio and esports setups with instant multi-item savings</p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {bundles.map((bundle) => (
              <div key={bundle.id} className="glass-card p-6 space-y-5 border-purple-electric/25">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-electric/20 text-purple-glow border border-purple-electric/35">
                      Save {Math.round(Number(bundle.bundle_discount_percent))}% Bundle
                    </span>
                    <h3 className="font-display text-xl font-bold text-white mt-2">{bundle.name}</h3>
                    <p className="text-xs text-silver-400 mt-1">{bundle.description}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-display text-xl font-bold text-white">{formatINR(bundle.bundle_price)}</div>
                    <div className="text-xs text-silver-500 line-through">{formatINR(bundle.regular_total)}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {bundle.items.map((bi) => (
                    <Link
                      key={bi.id}
                      to={`/product/${bi.product_detail.slug}`}
                      className="p-2.5 rounded-xl bg-obsidian-950/70 border border-white/10 hover:border-purple-electric/40 flex items-center gap-2.5"
                    >
                      {bi.product_detail.primary_image && (
                        <img src={bi.product_detail.primary_image} alt={bi.product_detail.name} className="w-10 h-10 rounded-lg object-cover shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{bi.product_detail.name}</div>
                        <div className="text-[11px] text-silver-400">{formatINR(bi.product_detail.discounted_price)}</div>
                      </div>
                    </Link>
                  ))}
                </div>

                <button type="button" onClick={() => handleAddBundle(bundle)} className="btn-primary w-full">
                  <ShoppingCart className="w-4 h-4" /> Add Bundle to Cart
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <ProductSection
        title="Best Sellers"
        subtitle="Proven flagship favorites backed by verified customer ratings"
        products={bestsellers}
        loading={loading}
        viewAllLink="/shop?bestseller=true"
      />

      <ProductSection
        title="Latest Arrivals"
        subtitle="Freshly stocked silicon and next-generation peripherals"
        products={latest}
        loading={loading}
        viewAllLink="/shop?ordering=-created_at"
      />

      <ProductSection
        title="Special Offers"
        subtitle="Limited-time price drops on flagship gear"
        products={offers}
        loading={loading}
        viewAllLink="/shop?on_sale=true"
      />

      <ProductSection
        title="Recommended for You"
        subtitle="Personalized hardware picks tailored to your browsing & orders"
        products={recommended}
        loading={loading}
        viewAllLink="/shop?featured=true"
      />

      {recentlyViewed.length > 0 && (
        <ProductSection
          title="Recently Viewed"
          subtitle="Pick up right where you left off"
          products={recentlyViewed}
          loading={false}
        />
      )}

      {/* Customer Reviews */}
      {reviews.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">Verified Customer Reviews</h2>
            <p className="text-sm text-silver-400 mt-1">Real hardware feedback from ElectroNova buyers</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {reviews.slice(0, 3).map((rev) => (
              <div key={rev.id} className="glass-card p-6 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-4 h-4 fill-amber-400 text-amber-400" />
                      ))}
                    </div>
                    {rev.is_verified_purchase && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                        <Shield className="w-3 h-3" /> Verified
                      </span>
                    )}
                  </div>
                  <h4 className="font-display font-semibold text-white">{rev.title}</h4>
                  <p className="text-sm text-silver-300 leading-relaxed">"{rev.comment}"</p>
                </div>
                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs text-silver-400">
                  <span className="font-medium text-silver-200">{rev.user_name}</span>
                  <Link to={`/product/${rev.product_slug}`} className="text-purple-glow hover:underline truncate max-w-[160px]">
                    {rev.product_name}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Newsletter Subscription */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="glass-card p-8 sm:p-12 text-center max-w-3xl mx-auto border-purple-electric/30">
          <div className="w-12 h-12 rounded-2xl bg-purple-electric/15 border border-purple-electric/35 flex items-center justify-center mx-auto mb-4 text-purple-glow">
            <Mail className="w-6 h-6" />
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">Join the ElectroNova Dispatch</h2>
          <p className="text-sm text-silver-300 mt-2 max-w-lg mx-auto">
            Receive restock alerts on limited hardware drops, firmware briefs, and exclusive subscriber coupons.
          </p>
          <form onSubmit={handleNewsletter} className="mt-6 flex flex-col sm:flex-row gap-3 max-w-md mx-auto">
            <input
              type="email"
              required
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              placeholder="Enter your email address"
              className="input-field flex-1"
            />
            <button type="submit" disabled={submittingNews} className="btn-primary shrink-0">
              {submittingNews ? 'Subscribing...' : 'Subscribe'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
