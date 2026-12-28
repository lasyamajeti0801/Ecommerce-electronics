import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Heart, ShoppingCart } from 'lucide-react';
import api from '../api/client';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useCart } from '../context/CartContext';
import { formatINR } from '../utils/format';

export function SharedWishlistPage() {
  const { token } = useParams();
  const { addToCart } = useCart();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/wishlist/shared/${token}/`)
      .then((res) => setData(res.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) return <LoadingSpinner label="Loading shared wishlist..." />;

  if (!data) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <Heart className="w-12 h-12 text-silver-500 mx-auto" />
        <h1 className="font-display text-2xl font-bold text-white">Shared Wishlist Unavailable</h1>
        <p className="text-sm text-silver-400">This wishlist link is invalid or has been made private by its owner.</p>
        <Link to="/shop" className="btn-primary inline-flex">Explore ElectroNova</Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <span className="text-xs font-semibold uppercase tracking-widest text-purple-glow">Shared Wishlist</span>
        <h1 className="font-display text-3xl font-bold text-white mt-1">{data.owner_name}'s Hardware Picks</h1>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {data.items.map((entry) => {
          const p = entry.product_detail;
          return (
            <div key={entry.id} className="glass-card overflow-hidden flex flex-col justify-between">
              <div>
                <Link to={`/product/${p.slug}`} className="block aspect-square bg-obsidian-950">
                  {p.primary_image && <img src={p.primary_image} alt={p.name} className="w-full h-full object-cover" />}
                </Link>
                <div className="p-4 space-y-1">
                  <div className="text-xs text-purple-glow uppercase">{p.brand_name}</div>
                  <Link to={`/product/${p.slug}`} className="font-display font-semibold text-white block">{p.name}</Link>
                  <div className="font-display font-bold text-white pt-1">{formatINR(p.discounted_price)}</div>
                </div>
              </div>
              <div className="p-4 pt-0">
                <button type="button" disabled={p.stock_quantity <= 0} onClick={() => addToCart(p, 1)} className="btn-primary w-full py-2 text-xs">
                  <ShoppingCart className="w-3.5 h-3.5" /> Add to My Cart
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
