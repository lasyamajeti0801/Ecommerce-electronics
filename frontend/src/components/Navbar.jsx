import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Clock,
  Cpu,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Scale,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCompare } from '../context/CompareContext';
import { formatINR } from '../utils/format';

export function Navbar() {
  const { user, isAuthenticated, isOwner, logout } = useAuth();
  const { cart, wishlist } = useCart();
  const { compareItems } = useCompare();

  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const searchWrapRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onDocClick = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (!dropdownOpen) return;
    const timer = setTimeout(() => {
      api
        .get(`/products/autocomplete/?q=${encodeURIComponent(searchQuery.trim())}`)
        .then((res) => setSuggestions(res.data))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, dropdownOpen]);

  const recordSearchTerm = (term) => {
    if (!term) return;
    try {
      const prev = JSON.parse(localStorage.getItem('electronova_recent_searches') || '[]');
      const next = [term, ...prev.filter((x) => x !== term)].slice(0, 6);
      localStorage.setItem('electronova_recent_searches', JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    if (isAuthenticated) {
      api.post('/products/search-history/', { query: term }).catch(() => {});
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q) recordSearchTerm(q);
    setDropdownOpen(false);
    setMobileOpen(false);
    navigate(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop');
  };

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const localRecent = (() => {
    try {
      return JSON.parse(localStorage.getItem('electronova_recent_searches') || '[]');
    } catch {
      return [];
    }
  })();

  const recentQueries = suggestions?.recent_searches?.length ? suggestions.recent_searches : localRecent;

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-obsidian-950/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-electric to-purple-deep flex items-center justify-center shadow-purple-soft border border-purple-glow/40">
            <Cpu className="w-5 h-5 text-white" />
          </div>
          <span className="font-display font-bold text-xl tracking-tight text-white">
            Electro<span className="text-purple-glow">Nova</span>
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-silver-300">
          <Link to="/shop" className="hover:text-white transition-colors">Shop</Link>
          <Link to="/shop?on_sale=true" className="hover:text-purple-glow transition-colors">Deals</Link>
          <Link to="/compare" className="hover:text-white transition-colors flex items-center gap-1">
            Compare
            {compareItems.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-purple-electric/25 text-purple-glow text-[10px]">
                {compareItems.length}
              </span>
            )}
          </Link>
          <Link to="/about" className="hover:text-white transition-colors">About</Link>
          <Link to="/contact" className="hover:text-white transition-colors">Contact</Link>
          {isOwner && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-electric/15 text-purple-glow border border-purple-electric/35 hover:bg-purple-electric/25 transition-colors"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Owner Console
            </Link>
          )}
        </nav>

        {/* Autocomplete Search */}
        <div ref={searchWrapRef} className="hidden lg:block flex-1 max-w-sm relative">
          <form onSubmit={handleSearch} className="relative">
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Search phones, laptops, audio..."
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-obsidian-900 border border-white/10 text-sm text-silver-100 placeholder-silver-500 focus:outline-none focus:border-purple-electric"
            />
            <Search className="w-4 h-4 text-silver-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          </form>

          {dropdownOpen && (suggestions || recentQueries.length > 0) && (
            <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-obsidian-900 border border-white/15 shadow-glass overflow-hidden z-50 max-h-96 overflow-y-auto">
              {!searchQuery.trim() && recentQueries.length > 0 && (
                <div className="p-3 space-y-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-silver-400 px-2 flex items-center gap-1.5">
                    <Clock className="w-3 h-3" /> Recent Searches
                  </div>
                  {recentQueries.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        setSearchQuery(q);
                        setDropdownOpen(false);
                        navigate(`/shop?search=${encodeURIComponent(q)}`);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-silver-200 hover:bg-white/5"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {suggestions?.categories?.length > 0 && (
                <div className="p-2 border-b border-white/10 flex flex-wrap gap-1.5">
                  {suggestions.categories.map((c) => (
                    <Link
                      key={c.slug}
                      to={`/shop?category=${c.slug}`}
                      onClick={() => setDropdownOpen(false)}
                      className="px-2.5 py-1 rounded-full bg-purple-electric/15 text-purple-glow text-[11px] hover:bg-purple-electric/25"
                    >
                      {c.name}
                    </Link>
                  ))}
                </div>
              )}

              {suggestions?.products?.length > 0 && (
                <div className="divide-y divide-white/5">
                  {suggestions.products.map((p) => (
                    <Link
                      key={p.id}
                      to={`/product/${p.slug}`}
                      onClick={() => {
                        recordSearchTerm(searchQuery.trim() || p.name);
                        setDropdownOpen(false);
                      }}
                      className="flex items-center gap-3 p-3 hover:bg-white/5 transition-colors"
                    >
                      {p.primary_image && (
                        <img src={p.primary_image} alt={p.name} className="w-10 h-10 rounded-lg object-cover bg-obsidian-950" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-white truncate">{p.name}</div>
                        <div className="text-[11px] text-silver-400">{p.brand_name}</div>
                      </div>
                      <div className="text-xs font-mono font-semibold text-purple-glow">{formatINR(p.discounted_price)}</div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            to="/compare"
            aria-label="Compare Products"
            className="md:hidden relative p-2 rounded-xl text-silver-300 hover:text-white hover:bg-white/5"
          >
            <Scale className="w-5 h-5" />
          </Link>

          <Link
            to="/wishlist"
            aria-label="Wishlist"
            className="relative p-2 rounded-xl text-silver-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            <Heart className="w-5 h-5" />
            {wishlist.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-purple-electric text-[10px] font-bold text-white flex items-center justify-center">
                {wishlist.length}
              </span>
            )}
          </Link>

          <Link
            to="/cart"
            aria-label="Shopping Cart"
            className="relative p-2 rounded-xl text-silver-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            <ShoppingBag className="w-5 h-5" />
            {cart.item_count > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-purple-electric text-[10px] font-bold text-white flex items-center justify-center">
                {cart.item_count}
              </span>
            )}
          </Link>

          {isAuthenticated ? (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/orders"
                className="p-2 rounded-xl text-silver-300 hover:text-white hover:bg-white/5 transition-colors"
                title="My Orders"
              >
                <Package className="w-5 h-5" />
              </Link>
              <Link
                to="/profile"
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm text-silver-100 transition-colors"
              >
                <User className="w-4 h-4 text-purple-glow" />
                <span className="max-w-[100px] truncate">{user.first_name || user.username}</span>
              </Link>
              <button
                onClick={handleLogout}
                title="Sign out"
                className="p-2 rounded-xl text-silver-400 hover:text-rose-400 hover:bg-white/5 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link to="/login" className="btn-secondary py-1.5 px-3.5 text-xs">
                Sign In
              </Link>
              <Link to="/register" className="btn-primary py-1.5 px-3.5 text-xs">
                Join
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 rounded-xl text-silver-300 hover:text-white hover:bg-white/5"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-obsidian-950 px-4 py-4 space-y-4">
          <form onSubmit={handleSearch} className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search electronics..."
              className="input-field pl-10"
            />
            <Search className="w-4 h-4 text-silver-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          </form>
          <div className="flex flex-col gap-2 text-sm">
            <Link to="/shop" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">All Products</Link>
            <Link to="/shop?on_sale=true" onClick={() => setMobileOpen(false)} className="py-2 text-purple-glow">Special Offers</Link>
            <Link to="/compare" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">Compare Products</Link>
            <Link to="/orders" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">Track Orders</Link>
            <Link to="/about" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">About Us</Link>
            <Link to="/contact" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">Contact Us</Link>
            {isOwner && (
              <Link to="/admin" onClick={() => setMobileOpen(false)} className="py-2 text-purple-glow font-semibold">
                Owner Admin Dashboard
              </Link>
            )}
          </div>
          <div className="pt-2 border-t border-white/10 flex gap-3">
            {isAuthenticated ? (
              <>
                <Link to="/profile" onClick={() => setMobileOpen(false)} className="btn-secondary flex-1 text-xs">Profile</Link>
                <button onClick={handleLogout} className="btn-primary flex-1 text-xs bg-rose-600 hover:bg-rose-500">Sign Out</button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary flex-1 text-xs">Sign In</Link>
                <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-primary flex-1 text-xs">Create Account</Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
