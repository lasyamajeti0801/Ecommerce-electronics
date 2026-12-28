import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Clock,
  Cpu,
  Globe,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Scale,
  Search,
  ShoppingBag,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCompare } from '../context/CompareContext';
import { useTheme } from '../context/ThemeContext';
import { useI18n } from '../context/I18nContext';
import { formatINR } from '../utils/format';

export function Navbar() {
  const { user, isAuthenticated, isOwner, logout } = useAuth();
  const { cart, wishlist } = useCart();
  const { compareItems } = useCompare();
  const { theme, toggleTheme } = useTheme();
  const { lang, changeLang, t } = useI18n();

  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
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
    if (!isAuthenticated) {
      setUnreadCount(0);
      setNotifications([]);
      return;
    }
    api
      .get('/engagement/notifications/')
      .then((res) => {
        setUnreadCount(res.data.unread_count || 0);
        setNotifications(res.data.notifications || []);
      })
      .catch(() => {});
  }, [isAuthenticated]);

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
      // Ignore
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
    // Route natural-language multi-word budget queries via NL search mode
    const looksNatural = /\b(under|below|above|best|for|with|cheapest|budget)\b/i.test(q);
    if (q && looksNatural) {
      navigate(`/shop?nl=${encodeURIComponent(q)}`);
    } else {
      navigate(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop');
    }
  };

  const handleMarkRead = async () => {
    try {
      await api.post('/engagement/notifications/mark-read/', {});
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    } catch {
      // Ignore
    }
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
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-purple-electric focus:text-white"
      >
        Skip to main content
      </a>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2 shrink-0 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-electric to-purple-deep flex items-center justify-center shadow-purple-soft border border-purple-glow/40">
            <Cpu className="w-5 h-5 text-white" />
          </div>
          <span className="font-display font-bold text-xl tracking-tight text-white">
            Electro<span className="text-purple-glow">Nova</span>
          </span>
        </Link>

        <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-5 text-sm font-medium text-silver-300">
          <Link to="/shop" className="hover:text-white transition-colors">{t('shop')}</Link>
          <Link to="/shop?on_sale=true" className="hover:text-purple-glow transition-colors">{t('deals')}</Link>
          <Link to="/compare" className="hover:text-white transition-colors flex items-center gap-1">
            {t('compare')}
            {compareItems.length > 0 && (
              <span className="px-1.5 rounded-full bg-purple-electric/25 text-purple-glow text-[10px]">
                {compareItems.length}
              </span>
            )}
          </Link>
          {isAuthenticated && (
            <Link to="/dashboard" className="hover:text-purple-glow transition-colors">{t('myHub')}</Link>
          )}
          {isOwner && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-electric/15 text-purple-glow border border-purple-electric/35 hover:bg-purple-electric/25 transition-colors text-xs"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              {t('ownerConsole')}
            </Link>
          )}
        </nav>

        {/* Autocomplete & NL Search */}
        <div ref={searchWrapRef} className="hidden lg:block flex-1 max-w-xs relative">
          <form onSubmit={handleSearch} className="relative" role="search">
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDropdownOpen(true);
              }}
              aria-label="Search electronics or describe what you need"
              placeholder="Search or ask: headphones under 30k..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-obsidian-900 border border-white/10 text-xs text-silver-100 placeholder-silver-500 focus:outline-none focus:border-purple-electric"
            />
            <Search className="w-3.5 h-3.5 text-silver-400 absolute left-3 top-1/2 -translate-y-1/2" />
          </form>

          {dropdownOpen && (suggestions || recentQueries.length > 0) && (
            <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-obsidian-900 border border-white/15 shadow-glass overflow-hidden z-50 max-h-96 overflow-y-auto">
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setDropdownOpen(false);
                    navigate(`/shop?nl=${encodeURIComponent(searchQuery.trim())}`);
                  }}
                  className="w-full text-left px-3 py-2.5 bg-purple-electric/15 text-purple-glow text-xs flex items-center gap-2 border-b border-white/10 hover:bg-purple-electric/25"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Smart AI Search: "{searchQuery.trim()}"
                </button>
              )}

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
                      {p.primary_image && <img src={p.primary_image} alt={p.name} className="w-9 h-9 rounded-lg object-cover bg-obsidian-950" />}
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

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Language Switcher */}
          <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-xs">
            <Globe className="w-3.5 h-3.5 text-purple-glow" />
            <select
              value={lang}
              onChange={(e) => changeLang(e.target.value)}
              aria-label="Select Language"
              className="bg-transparent text-silver-200 focus:outline-none cursor-pointer"
            >
              <option value="en" className="bg-obsidian-900">EN</option>
              <option value="hi" className="bg-obsidian-900">HI</option>
              <option value="es" className="bg-obsidian-900">ES</option>
            </select>
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 rounded-xl text-silver-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Notification Bell */}
          {isAuthenticated && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 rounded-xl text-silver-300 hover:text-white hover:bg-white/5 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 glass-card p-3 space-y-2 z-50 border-white/15">
                  <div className="flex items-center justify-between text-xs font-semibold text-white">
                    <span>Notifications</span>
                    <button type="button" onClick={handleMarkRead} className="text-purple-glow hover:underline text-[11px]">
                      Mark read
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-silver-400 py-2">No notifications yet.</p>
                    ) : (
                      notifications.slice(0, 5).map((n) => (
                        <Link
                          key={n.id}
                          to={n.link || '/dashboard'}
                          onClick={() => setNotifOpen(false)}
                          className="block p-2 rounded-lg bg-obsidian-950/75 hover:bg-white/5 text-xs"
                        >
                          <div className="font-semibold text-white">{n.title}</div>
                          <div className="text-silver-400 line-clamp-2">{n.message}</div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <Link to="/wishlist" aria-label="Wishlist" className="relative p-2 rounded-xl text-silver-300 hover:text-white hover:bg-white/5 transition-colors">
            <Heart className="w-4 h-4" />
            {wishlist.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-purple-electric text-[10px] font-bold text-white flex items-center justify-center">
                {wishlist.length}
              </span>
            )}
          </Link>

          <Link to="/cart" aria-label="Shopping Cart" className="relative p-2 rounded-xl text-silver-300 hover:text-white hover:bg-white/5 transition-colors">
            <ShoppingBag className="w-4 h-4" />
            {cart.item_count > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-purple-electric text-[10px] font-bold text-white flex items-center justify-center">
                {cart.item_count}
              </span>
            )}
          </Link>

          {isAuthenticated ? (
            <div className="hidden sm:flex items-center gap-1.5">
              <Link to="/orders" className="p-2 rounded-xl text-silver-300 hover:text-white hover:bg-white/5 transition-colors" title="My Orders">
                <Package className="w-4 h-4" />
              </Link>
              <Link
                to="/profile"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-silver-100 transition-colors"
              >
                <User className="w-3.5 h-3.5 text-purple-glow" />
                <span className="max-w-[80px] truncate">{user.first_name || user.username}</span>
              </Link>
              <button onClick={handleLogout} title="Sign out" aria-label="Sign out" className="p-2 rounded-xl text-silver-400 hover:text-rose-400 hover:bg-white/5">
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link to="/login" className="btn-secondary py-1.5 px-3 text-xs">Sign In</Link>
              <Link to="/register" className="btn-primary py-1.5 px-3 text-xs">Join</Link>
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
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search electronics..." className="input-field pl-10" />
            <Search className="w-4 h-4 text-silver-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          </form>
          <div className="flex flex-col gap-2 text-sm">
            <Link to="/shop" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">{t('shop')}</Link>
            <Link to="/compare" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">{t('compare')}</Link>
            {isAuthenticated && <Link to="/dashboard" onClick={() => setMobileOpen(false)} className="py-2 text-purple-glow">{t('myHub')}</Link>}
            <Link to="/orders" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">Track Orders</Link>
            {isOwner && <Link to="/admin" onClick={() => setMobileOpen(false)} className="py-2 text-purple-glow font-semibold">{t('ownerConsole')}</Link>}
          </div>
        </div>
      )}
    </header>
  );
}
