import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Filter, RotateCcw, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import api from '../api/client';
import { ProductCard } from '../components/ProductCard';
import { ProductCardSkeleton } from '../components/LoadingSpinner';

export function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [products, setProducts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [nextPage, setNextPage] = useState(null);
  const [prevPage, setPrevPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [nlIntent, setNlIntent] = useState(null);

  const search = searchParams.get('search') || '';
  const nlQuery = searchParams.get('nl') || '';
  const category = searchParams.get('category') || '';
  const brand = searchParams.get('brand') || '';
  const minPrice = searchParams.get('min_price') || '';
  const maxPrice = searchParams.get('max_price') || '';
  const minRating = searchParams.get('min_rating') || '';
  const inStock = searchParams.get('in_stock') || '';
  const onSale = searchParams.get('on_sale') || '';
  const trending = searchParams.get('trending') || '';
  const bestseller = searchParams.get('bestseller') || '';
  const featured = searchParams.get('featured') || '';
  const ordering = searchParams.get('ordering') || '-created_at';
  const page = Number(searchParams.get('page') || 1);

  const [searchDraft, setSearchDraft] = useState(nlQuery || search);

  useEffect(() => {
    setSearchDraft(nlQuery || search);
  }, [search, nlQuery]);

  useEffect(() => {
    Promise.all([api.get('/categories/'), api.get('/categories/brands/')])
      .then(([catRes, brandRes]) => {
        setCategories(catRes.data);
        setBrands(brandRes.data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    if (nlQuery) {
      api
        .get(`/products/nl-search/?q=${encodeURIComponent(nlQuery)}`)
        .then((res) => {
          if (!active) return;
          setNlIntent(res.data.parsed_intent || null);
          setProducts(res.data.results || []);
          setTotalCount(res.data.count || 0);
          setNextPage(null);
          setPrevPage(null);
        })
        .catch(() => {
          if (active) setProducts([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }

    setNlIntent(null);
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (category) params.set('category', category);
    if (brand) params.set('brand', brand);
    if (minPrice) params.set('min_price', minPrice);
    if (maxPrice) params.set('max_price', maxPrice);
    if (minRating) params.set('min_rating', minRating);
    if (inStock) params.set('in_stock', inStock);
    if (onSale) params.set('on_sale', onSale);
    if (trending) params.set('trending', trending);
    if (bestseller) params.set('bestseller', bestseller);
    if (featured) params.set('featured', featured);
    if (ordering) params.set('ordering', ordering);
    if (page > 1) params.set('page', String(page));

    api
      .get(`/products/?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setProducts(res.data.results || []);
        setTotalCount(res.data.count || 0);
        setNextPage(res.data.next);
        setPrevPage(res.data.previous);
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, nlQuery, category, brand, minPrice, maxPrice, minRating, inStock, onSale, trending, bestseller, featured, ordering, page]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const resetFilters = () => {
    setSearchDraft('');
    setSearchParams({});
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchDraft.trim();
    if (!q) {
      const next = new URLSearchParams(searchParams);
      next.delete('search');
      next.delete('nl');
      setSearchParams(next);
      return;
    }
    const next = new URLSearchParams(searchParams);
    if (/\b(under|below|above|best|for|with|cheapest|budget)\b/i.test(q)) {
      next.delete('search');
      next.set('nl', q);
    } else {
      next.delete('nl');
      next.set('search', q);
    }
    next.delete('page');
    setSearchParams(next);
  };

  const FilterPanel = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-display font-semibold text-white flex items-center gap-2">
          <Filter className="w-4 h-4 text-purple-glow" /> Filters
        </h3>
        <button
          type="button"
          onClick={resetFilters}
          className="text-xs text-silver-400 hover:text-purple-glow inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      {/* Category */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-silver-400 mb-2.5">
          Category
        </label>
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => updateParam('category', '')}
            className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
              !category ? 'bg-purple-electric/20 text-purple-glow border border-purple-electric/40' : 'text-silver-300 hover:bg-white/5'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => updateParam('category', cat.slug)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm flex items-center justify-between transition-colors ${
                category === cat.slug
                  ? 'bg-purple-electric/20 text-purple-glow border border-purple-electric/40'
                  : 'text-silver-300 hover:bg-white/5'
              }`}
            >
              <span>{cat.name}</span>
              <span className="text-xs text-silver-500">{cat.product_count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Brand */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-silver-400 mb-2">
          Brand
        </label>
        <select
          value={brand}
          onChange={(e) => updateParam('brand', e.target.value)}
          className="input-field"
        >
          <option value="">All Brands</option>
          {brands.map((b) => (
            <option key={b.id} value={b.slug}>
              {b.name} ({b.product_count})
            </option>
          ))}
        </select>
      </div>

      {/* Price Range */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-silver-400 mb-2">
          Price Range (₹)
        </label>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            placeholder="Min"
            value={minPrice}
            onChange={(e) => updateParam('min_price', e.target.value)}
            className="input-field text-xs"
          />
          <input
            type="number"
            min="0"
            placeholder="Max"
            value={maxPrice}
            onChange={(e) => updateParam('max_price', e.target.value)}
            className="input-field text-xs"
          />
        </div>
      </div>

      {/* Rating */}
      <div>
        <label className="block text-xs font-semibold uppercase tracking-wider text-silver-400 mb-2">
          Minimum Rating
        </label>
        <select
          value={minRating}
          onChange={(e) => updateParam('min_rating', e.target.value)}
          className="input-field"
        >
          <option value="">Any Rating</option>
          <option value="4.5">4.5★ & above</option>
          <option value="4">4.0★ & above</option>
          <option value="3">3.0★ & above</option>
        </select>
      </div>

      {/* Availability & Deals */}
      <div className="space-y-2.5 pt-2 border-t border-white/10">
        <label className="flex items-center gap-2.5 text-sm text-silver-200 cursor-pointer">
          <input
            type="checkbox"
            checked={inStock === 'true'}
            onChange={(e) => updateParam('in_stock', e.target.checked ? 'true' : '')}
            className="rounded border-white/20 bg-obsidian-800 text-purple-electric focus:ring-purple-electric"
          />
          In Stock Only
        </label>
        <label className="flex items-center gap-2.5 text-sm text-silver-200 cursor-pointer">
          <input
            type="checkbox"
            checked={onSale === 'true'}
            onChange={(e) => updateParam('on_sale', e.target.checked ? 'true' : '')}
            className="rounded border-white/20 bg-obsidian-800 text-purple-electric focus:ring-purple-electric"
          />
          Special Offers Only
        </label>
      </div>
    </div>
  );

  const totalPages = Math.max(1, Math.ceil(totalCount / 12));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-8 border-b border-white/10">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">ElectroNova Catalog</h1>
          <p className="text-sm text-silver-400 mt-1">
            {totalCount} precision electronics product{totalCount === 1 ? '' : 's'} found
          </p>
          {nlIntent && (
            <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
              <span className="inline-flex items-center gap-1 text-purple-glow font-medium">
                <Sparkles className="w-3.5 h-3.5" /> AI Parsed Intent:
              </span>
              {nlIntent.category_slug && <span className="px-2 py-0.5 rounded-full bg-purple-electric/15 text-purple-glow border border-purple-electric/30">Category: {nlIntent.category_slug}</span>}
              {nlIntent.brand_slug && <span className="px-2 py-0.5 rounded-full bg-purple-electric/15 text-purple-glow border border-purple-electric/30">Brand: {nlIntent.brand_slug}</span>}
              {nlIntent.max_price && <span className="px-2 py-0.5 rounded-full bg-purple-electric/15 text-purple-glow border border-purple-electric/30">Under ₹{Number(nlIntent.max_price).toLocaleString('en-IN')}</span>}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 sm:w-64">
            <input
              type="text"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Search SKU, model, brand..."
              className="input-field pl-9"
            />
            <Search className="w-4 h-4 text-silver-400 absolute left-3 top-1/2 -translate-y-1/2" />
          </form>

          <select
            value={ordering}
            onChange={(e) => updateParam('ordering', e.target.value)}
            className="input-field w-auto"
            aria-label="Sort products"
          >
            <option value="-created_at">Newest Arrivals</option>
            <option value="price">Price: Low to High</option>
            <option value="-price">Price: High to Low</option>
            <option value="popularity">Most Popular</option>
            <option value="-rating_avg">Top Rated</option>
          </select>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
            className="lg:hidden btn-secondary py-2.5 px-3.5"
          >
            <SlidersHorizontal className="w-4 h-4" /> Filters
          </button>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 pt-8">
        <aside className={`${mobileFiltersOpen ? 'block' : 'hidden'} lg:block`}>
          <div className="glass-card p-6 sticky top-24">{FilterPanel}</div>
        </aside>

        <div className="lg:col-span-3 space-y-8">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="glass-card p-12 text-center space-y-4">
              <p className="font-display text-xl text-white">No matching electronics found</p>
              <p className="text-sm text-silver-400">Try clearing one or more filters or broadening your search term.</p>
              <button onClick={resetFilters} className="btn-primary mx-auto">
                Reset All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                disabled={!prevPage}
                onClick={() => updateParam('page', String(Math.max(1, page - 1)))}
                className="btn-secondary px-4 py-2 text-xs"
              >
                Previous
              </button>
              <span className="text-sm text-silver-300 font-mono">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={!nextPage}
                onClick={() => updateParam('page', String(page + 1))}
                className="btn-secondary px-4 py-2 text-xs"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
