import { Link } from 'react-router-dom';
import { Heart, ShoppingCart, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatINR } from '../utils/format';

export function WishlistPage() {
  const { isAuthenticated } = useAuth();
  const { wishlist, addToCart, toggleWishlist } = useCart();

  if (!isAuthenticated) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-4">
        <Heart className="w-12 h-12 text-purple-glow mx-auto" />
        <h1 className="font-display text-3xl font-bold text-white">Your ElectroNova Wishlist</h1>
        <p className="text-sm text-silver-400">Sign in to persist and sync your saved electronics across devices.</p>
        <Link to="/login" className="btn-primary inline-flex">
          Sign In
        </Link>
      </div>
    );
  }

  const handleMoveToCart = async (product) => {
    const ok = await addToCart(product, 1);
    if (ok) {
      await toggleWishlist(product);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="font-display text-3xl font-bold text-white mb-8">Saved Wishlist ({wishlist.length})</h1>

      {wishlist.length === 0 ? (
        <div className="glass-card p-12 text-center space-y-4">
          <p className="text-lg font-display text-white">No saved products yet</p>
          <p className="text-sm text-silver-400">Tap the heart icon on any product to save it for later.</p>
          <Link to="/shop" className="btn-primary inline-flex">
            Explore Products
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {wishlist.map((entry) => {
            const p = entry.product_detail;
            return (
              <div key={entry.id} className="glass-card overflow-hidden flex flex-col justify-between">
                <div>
                  <Link to={`/product/${p.slug}`} className="block aspect-square bg-obsidian-950">
                    {p.primary_image && (
                      <img src={p.primary_image} alt={p.name} className="w-full h-full object-cover" />
                    )}
                  </Link>
                  <div className="p-4 space-y-1.5">
                    <div className="text-xs text-purple-glow uppercase font-medium">{p.brand_name}</div>
                    <Link to={`/product/${p.slug}`} className="font-display font-semibold text-white block line-clamp-2">
                      {p.name}
                    </Link>
                    <div className="font-display font-bold text-lg text-white pt-1">{formatINR(p.discounted_price)}</div>
                  </div>
                </div>
                <div className="p-4 pt-0 flex gap-2">
                  <button
                    type="button"
                    disabled={p.stock_quantity <= 0}
                    onClick={() => handleMoveToCart(p)}
                    className="btn-primary flex-1 py-2 text-xs"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" /> Move to Cart
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWishlist(p)}
                    className="btn-secondary p-2"
                    aria-label="Remove from wishlist"
                  >
                    <Trash2 className="w-4 h-4 text-rose-400" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
