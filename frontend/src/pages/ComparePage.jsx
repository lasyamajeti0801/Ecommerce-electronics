import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Scale, ShoppingCart, Sparkles, Star, Trash2 } from 'lucide-react';
import api from '../api/client';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useCart } from '../context/CartContext';
import { useCompare } from '../context/CompareContext';
import { formatINR } from '../utils/format';

export function ComparePage() {
  const [searchParams] = useSearchParams();
  const { compareItems, toggleCompare, clearCompare } = useCompare();
  const { addToCart } = useCart();

  const [products, setProducts] = useState([]);
  const [specKeys, setSpecKeys] = useState([]);
  const [aiVerdict, setAiVerdict] = useState(null);
  const [loading, setLoading] = useState(true);

  const slugs = searchParams.get('slugs') || compareItems.map((i) => i.slug).join(',');

  useEffect(() => {
    if (!slugs) {
      setProducts([]);
      setSpecKeys([]);
      setAiVerdict(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .get(`/products/compare/?slugs=${encodeURIComponent(slugs)}`)
      .then((res) => {
        setProducts(res.data.products || []);
        setSpecKeys(res.data.spec_keys || []);
        setAiVerdict(res.data.ai_verdict || null);
      })
      .catch(() => {
        setProducts([]);
      })
      .finally(() => setLoading(false));
  }, [slugs]);

  if (loading) return <LoadingSpinner label="Comparing hardware specifications..." />;

  if (products.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <Scale className="w-12 h-12 text-purple-glow mx-auto" />
        <h1 className="font-display text-3xl font-bold text-white">Product Comparison</h1>
        <p className="text-sm text-silver-400">Select 2 to 4 electronics from the catalog to compare specs side-by-side.</p>
        <Link to="/shop" className="btn-primary inline-flex">
          Browse Electronics
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Side-by-Side Comparison</h1>
          <p className="text-sm text-silver-400 mt-1">Comparing {products.length} electronics products</p>
        </div>
        <button type="button" onClick={clearCompare} className="btn-secondary text-xs">
          Clear All
        </button>
      </div>

      {aiVerdict?.summary && (
        <div className="glass-card p-5 border-purple-electric/40 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-purple-glow flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" /> AI Comparison Verdict
          </div>
          <p className="text-sm text-silver-200 leading-relaxed">{aiVerdict.summary}</p>
          {aiVerdict.highlights?.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {aiVerdict.highlights.map((h) => (
                <span key={h} className="px-2.5 py-1 rounded-full bg-purple-electric/15 border border-purple-electric/30 text-xs text-purple-glow">
                  {h}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="glass-card overflow-x-auto">
        <table className="w-full text-sm text-left min-w-[680px]">
          <thead className="border-b border-white/10">
            <tr>
              <th className="p-4 w-48 text-xs uppercase tracking-wider text-silver-400 align-top">Feature</th>
              {products.map((p) => (
                <th key={p.id} className="p-4 align-top min-w-[220px]">
                  <div className="space-y-3">
                    <div className="relative aspect-square w-36 rounded-xl overflow-hidden bg-obsidian-950 border border-white/10">
                      {p.primary_image && <img src={p.primary_image} alt={p.name} className="w-full h-full object-cover" />}
                      <button
                        type="button"
                        onClick={() => toggleCompare(p)}
                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-obsidian-900/90 text-silver-400 hover:text-rose-400"
                        title="Remove from compare"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <Link to={`/product/${p.slug}`} className="font-display font-semibold text-white hover:text-purple-glow block">
                      {p.name}
                    </Link>
                    <button
                      type="button"
                      disabled={p.stock_quantity <= 0}
                      onClick={() => addToCart(p, 1)}
                      className="btn-primary py-1.5 px-3 text-xs"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" /> Add to Cart
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            <tr>
              <td className="p-4 font-medium text-silver-400">Brand</td>
              {products.map((p) => <td key={p.id} className="p-4 text-purple-glow font-medium">{p.brand_name}</td>)}
            </tr>
            <tr>
              <td className="p-4 font-medium text-silver-400">Price</td>
              {products.map((p) => (
                <td key={p.id} className="p-4 font-display font-bold text-white">
                  {formatINR(p.discounted_price)}
                  {Number(p.discount_percent) > 0 && (
                    <span className="ml-2 text-xs text-silver-500 line-through font-normal">{formatINR(p.price)}</span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-4 font-medium text-silver-400">Rating</td>
              {products.map((p) => (
                <td key={p.id} className="p-4">
                  <span className="inline-flex items-center gap-1 text-silver-200">
                    <Star className="w-4 h-4 fill-amber-400 text-amber-400" /> {Number(p.rating_avg || 0).toFixed(1)} ({p.review_count})
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-4 font-medium text-silver-400">Availability</td>
              {products.map((p) => (
                <td key={p.id} className="p-4 text-xs">
                  {p.stock_quantity > 0 ? (
                    <span className="text-emerald-300">{p.stock_quantity} in stock</span>
                  ) : (
                    <span className="text-rose-400">Out of stock</span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-4 font-medium text-silver-400">Warranty</td>
              {products.map((p) => (
                <td key={p.id} className="p-4 text-xs text-silver-300">{p.warranty_details}</td>
              ))}
            </tr>
            {specKeys.map((key) => (
              <tr key={key}>
                <td className="p-4 font-medium text-silver-400">{key}</td>
                {products.map((p) => (
                  <td key={p.id} className="p-4 text-xs font-mono text-silver-200">
                    {p.specifications?.[key] || '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
