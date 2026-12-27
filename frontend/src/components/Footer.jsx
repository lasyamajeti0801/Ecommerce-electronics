import { Link } from 'react-router-dom';
import { Cpu, ShieldCheck, Truck, Headphones } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-obsidian-950 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        {/* Trust Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pb-12 border-b border-white/10">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-purple-electric/15 text-purple-glow border border-purple-electric/30">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-display font-semibold text-sm text-white">Verified Razorpay Checkout</h4>
              <p className="text-xs text-silver-400">256-bit encrypted & signature-verified payments</p>
            </div>
          </div>
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-purple-electric/15 text-purple-glow border border-purple-electric/30">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-display font-semibold text-sm text-white">Insured Express Dispatch</h4>
              <p className="text-xs text-silver-400">Complimentary shipping on orders over ₹5,000</p>
            </div>
          </div>
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 rounded-xl bg-purple-electric/15 text-purple-glow border border-purple-electric/30">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-display font-semibold text-sm text-white">Official Brand Warranty</h4>
              <p className="text-xs text-silver-400">100% authentic electronics with GST invoice</p>
            </div>
          </div>
        </div>

        {/* Links Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 py-12">
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-electric to-purple-deep flex items-center justify-center">
                <Cpu className="w-4 h-4 text-white" />
              </div>
              <span className="font-display font-bold text-lg text-white">
                Electro<span className="text-purple-glow">Nova</span>
              </span>
            </Link>
            <p className="text-sm text-silver-400 leading-relaxed">
              Curated flagship hardware for engineers, creators, and discerning tech enthusiasts across India.
            </p>
          </div>

          <div>
            <h5 className="font-display font-semibold text-white text-sm mb-4">Categories</h5>
            <ul className="space-y-2.5 text-sm text-silver-400">
              <li><Link to="/shop?category=smartphones" className="hover:text-purple-glow transition-colors">Smartphones</Link></li>
              <li><Link to="/shop?category=laptops" className="hover:text-purple-glow transition-colors">Laptops</Link></li>
              <li><Link to="/shop?category=headphones" className="hover:text-purple-glow transition-colors">Headphones</Link></li>
              <li><Link to="/shop?category=smartwatches" className="hover:text-purple-glow transition-colors">Smartwatches</Link></li>
              <li><Link to="/shop?category=cameras" className="hover:text-purple-glow transition-colors">Cameras</Link></li>
            </ul>
          </div>

          <div>
            <h5 className="font-display font-semibold text-white text-sm mb-4">Customer Care</h5>
            <ul className="space-y-2.5 text-sm text-silver-400">
              <li><Link to="/orders" className="hover:text-purple-glow transition-colors">Track Your Order</Link></li>
              <li><Link to="/faq" className="hover:text-purple-glow transition-colors">FAQ</Link></li>
              <li><Link to="/returns" className="hover:text-purple-glow transition-colors">Returns & Refunds</Link></li>
              <li><Link to="/contact" className="hover:text-purple-glow transition-colors">Contact Support</Link></li>
            </ul>
          </div>

          <div>
            <h5 className="font-display font-semibold text-white text-sm mb-4">Company</h5>
            <ul className="space-y-2.5 text-sm text-silver-400">
              <li><Link to="/about" className="hover:text-purple-glow transition-colors">About ElectroNova</Link></li>
              <li><Link to="/privacy" className="hover:text-purple-glow transition-colors">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-purple-glow transition-colors">Terms & Conditions</Link></li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-silver-500">
          <p>© {new Date().getFullYear()} ElectroNova Retail Pvt. Ltd. All rights reserved.</p>
          <p>Single-Vendor Flagship Store • Powered by Django, PostgreSQL & Razorpay</p>
        </div>
      </div>
    </footer>
  );
}
