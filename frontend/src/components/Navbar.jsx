import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Cpu,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

export function Navbar() {
  const { user, isAuthenticated, isOwner, logout } = useAuth();
  const { cart, wishlist } = useCart();
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop');
    setMobileOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-obsidian-950/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-electric to-purple-deep flex items-center justify-center shadow-purple-soft border border-purple-glow/40">
            <Cpu className="w-5 h-5 text-white" />
          </div>
          <span className="font-display font-bold text-xl tracking-tight text-white">
            Electro<span className="text-purple-glow">Nova</span>
          </span>
        </Link>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-silver-300">
          <Link to="/shop" className="hover:text-white transition-colors">
            Shop
          </Link>
          <Link to="/shop?on_sale=true" className="hover:text-purple-glow transition-colors">
            Deals
          </Link>
          <Link to="/about" className="hover:text-white transition-colors">
            About
          </Link>
          <Link to="/contact" className="hover:text-white transition-colors">
            Contact
          </Link>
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

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="hidden lg:flex flex-1 max-w-sm relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search phones, laptops, audio..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-obsidian-900 border border-white/10 text-sm text-silver-100 placeholder-silver-500 focus:outline-none focus:border-purple-electric"
          />
          <Search className="w-4 h-4 text-silver-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        </form>

        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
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

          {/* Mobile Menu Toggle */}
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

      {/* Mobile Drawer */}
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
            <Link to="/shop" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">
              All Products
            </Link>
            <Link to="/shop?on_sale=true" onClick={() => setMobileOpen(false)} className="py-2 text-purple-glow">
              Special Offers
            </Link>
            <Link to="/orders" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">
              Track Orders
            </Link>
            <Link to="/about" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">
              About Us
            </Link>
            <Link to="/contact" onClick={() => setMobileOpen(false)} className="py-2 text-silver-200">
              Contact Us
            </Link>
            {isOwner && (
              <Link to="/admin" onClick={() => setMobileOpen(false)} className="py-2 text-purple-glow font-semibold">
                Owner Admin Dashboard
              </Link>
            )}
          </div>
          <div className="pt-2 border-t border-white/10 flex gap-3">
            {isAuthenticated ? (
              <>
                <Link to="/profile" onClick={() => setMobileOpen(false)} className="btn-secondary flex-1 text-xs">
                  Profile
                </Link>
                <button onClick={handleLogout} className="btn-primary flex-1 text-xs bg-rose-600 hover:bg-rose-500">
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary flex-1 text-xs">
                  Sign In
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-primary flex-1 text-xs">
                  Create Account
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
