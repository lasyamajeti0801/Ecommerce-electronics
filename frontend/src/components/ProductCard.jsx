import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CalendarClock, Heart, Scale, ShoppingCart, Sparkles, Star } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useCompare } from '../context/CompareContext';
import { formatINR } from '../utils/format';

export function ProductCard({ product }) {
  const { addToCart, toggleWishlist, isInWishlist } = useCart();
  const { isInCompare, toggleCompare } = useCompare();
  const wishlisted = isInWishlist(product.id);
  const compared = isInCompare(product.slug);
  const hasDiscount = Number(product.discount_percent) > 0;
  const isPreorder = Boolean(product.is_preorder);
  const outOfStock = !isPreorder && product.stock_quantity <= 0;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -6, scale: 1.01 }}
      transition={{ duration: 0.22 }}
      className="group glass-card overflow-hidden flex flex-col justify-between hover:border-purple-electric/50 hover:shadow-purple-soft transition-all"
    >
      <div>
        <div className="relative aspect-square bg-obsidian-950 overflow-hidden">
          <Link to={`/product/${product.slug}`} className="block w-full h-full">
            {product.primary_image ? (
              <img
                src={product.primary_image}
                alt={product.name}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-silver-500 text-xs">
                No Image
              </div>
            )}
          </Link>

          <div className="absolute top-3 left-3 flex flex-col gap-1.5">
            {isPreorder && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500 text-obsidian-950 inline-flex items-center gap-1">
                <CalendarClock className="w-3 h-3" /> Pre-Order
              </span>
            )}
            {hasDiscount && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-electric text-white shadow-purple-soft">
                -{Math.round(Number(product.discount_percent))}%
              </span>
            )}
            {product.is_trending && !hasDiscount && !isPreorder && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-obsidian-900/90 text-purple-glow border border-purple-electric/40 inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Trending
              </span>
            )}
            {outOfStock && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-500/90 text-white">
                Out of Stock
              </span>
            )}
          </div>

          <div className="absolute top-3 right-3 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => toggleWishlist(product)}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
              className={`p-2 rounded-full backdrop-blur-md border transition-all ${
                wishlisted
                  ? 'bg-purple-electric text-white border-purple-glow'
                  : 'bg-obsidian-900/75 text-silver-300 border-white/10 hover:text-white hover:border-purple-electric/50'
              }`}
            >
              <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => toggleCompare(product)}
              aria-label={compared ? 'Remove from compare' : 'Add to compare'}
              title="Compare specs"
              className={`p-2 rounded-full backdrop-blur-md border transition-all ${
                compared
                  ? 'bg-purple-electric text-white border-purple-glow'
                  : 'bg-obsidian-900/75 text-silver-300 border-white/10 hover:text-white hover:border-purple-electric/50'
              }`}
            >
              <Scale className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-silver-400">
            <span className="uppercase tracking-wider font-medium text-purple-glow">{product.brand_name}</span>
            <span className="inline-flex items-center gap-1 text-silver-300">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              {Number(product.rating_avg || 0).toFixed(1)}
            </span>
          </div>

          <Link
            to={`/product/${product.slug}`}
            className="block font-display font-semibold text-silver-100 group-hover:text-purple-glow transition-colors line-clamp-2 min-h-[2.75rem]"
          >
            {product.name}
          </Link>

          <p className="text-xs text-silver-400 line-clamp-2">{product.short_description}</p>
        </div>
      </div>

      <div className="px-4 pb-4 pt-2 flex items-end justify-between gap-2 border-t border-white/5 mt-auto">
        <div>
          <div className="text-lg font-display font-bold text-white">
            {formatINR(product.discounted_price)}
          </div>
          {hasDiscount && (
            <div className="text-xs text-silver-500 line-through">{formatINR(product.price)}</div>
          )}
        </div>

        <button
          type="button"
          disabled={outOfStock}
          onClick={() => addToCart(product, 1)}
          className="btn-primary px-3.5 py-2 text-xs rounded-xl shrink-0"
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          {outOfStock ? 'Sold Out' : isPreorder ? 'Pre-Order' : 'Add'}
        </button>
      </div>
    </motion.article>
  );
}
