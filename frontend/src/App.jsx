import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { CompareProvider } from './context/CompareContext';
import { I18nProvider } from './context/I18nContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CompareBar } from './components/CompareBar';
import { AIAssistantWidget } from './components/AIAssistantWidget';
import { ProtectedRoute } from './components/ProtectedRoute';

import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ComparePage } from './pages/ComparePage';
import { CartPage } from './pages/CartPage';
import { WishlistPage } from './pages/WishlistPage';
import { SharedWishlistPage } from './pages/SharedWishlistPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { ProfilePage } from './pages/ProfilePage';
import { PersonalDashboardPage } from './pages/PersonalDashboardPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrdersPage } from './pages/OrdersPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { AboutPage, ContactPage, FaqPage, PolicyPage } from './pages/InfoPages';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.main
        id="main-content"
        role="main"
        key={location.pathname}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="flex-1"
      >
        <Routes location={location}>
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/product/:slug" element={<ProductDetailPage />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/wishlist/shared/:token" element={<SharedWishlistPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/orders/:orderNumber" element={<OrderDetailPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/dashboard" element={<ProtectedRoute><PersonalDashboardPage /></ProtectedRoute>} />
          <Route path="/orders" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute requireOwner><AdminDashboardPage /></ProtectedRoute>} />

          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/faq" element={<FaqPage />} />
          <Route
            path="/privacy"
            element={
              <PolicyPage
                title="Privacy Policy"
                sections={[
                  ['Data We Collect', 'ElectroNova collects only account profile, shipping address, and order metadata required to fulfill purchases and issue GST invoices.'],
                  ['Payment Security', 'Card, UPI, and netbanking details are processed exclusively through Razorpay encrypted checkout. ElectroNova never stores raw payment instrument numbers.'],
                  ['Account Control', 'You may update your profile details, shipping addresses, and newsletter preferences anytime from your Account page.'],
                ]}
              />
            }
          />
          <Route
            path="/terms"
            element={
              <PolicyPage
                title="Terms & Conditions"
                sections={[
                  ['Pricing & Availability', 'All product prices are listed in INR inclusive of GST. Final order totals and inventory availability are validated server-side at checkout.'],
                  ['Warranty', 'All electronics sold on ElectroNova carry official manufacturer warranty terms applicable in India.'],
                ]}
              />
            }
          />
          <Route
            path="/returns"
            element={
              <PolicyPage
                title="Return & Refund Policy"
                sections={[
                  ['7-Day Replacement Window', 'Defective or transit-damaged electronics qualify for a replacement within 7 days of delivery upon inspection of unboxing proof.'],
                  ['Order Cancellations & Returns', 'Eligible orders can be cancelled or submitted for return directly from Order Details for review, refund initiation, and stock restoration.'],
                ]}
              />
            }
          />
        </Routes>
      </motion.main>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <I18nProvider>
          <ToastProvider>
            <AuthProvider>
              <CartProvider>
                <CompareProvider>
                  <div className="min-h-screen flex flex-col bg-obsidian-950 text-silver-100">
                    <Navbar />
                    <AnimatedRoutes />
                    <Footer />
                    <CompareBar />
                    <AIAssistantWidget />
                  </div>
                </CompareProvider>
              </CartProvider>
            </AuthProvider>
          </ToastProvider>
        </I18nProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
