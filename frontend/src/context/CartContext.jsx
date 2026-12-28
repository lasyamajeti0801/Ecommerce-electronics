import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { extractApiError } from '../utils/format';

const CartContext = createContext(null);

const GUEST_CART_KEY = 'electronova_guest_cart';

export function CartProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [cart, setCart] = useState({ items: [], subtotal: '0.00', item_count: 0 });
  const [wishlist, setWishlist] = useState([]);
  const [cartLoading, setCartLoading] = useState(false);

  const loadGuestCart = () => {
    try {
      const raw = localStorage.getItem(GUEST_CART_KEY);
      const items = raw ? JSON.parse(raw) : [];
      const subtotal = items.reduce(
        (sum, item) => sum + Number(item.product_detail.discounted_price) * item.quantity,
        0
      );
      const item_count = items.reduce((sum, item) => sum + item.quantity, 0);
      setCart({ items, subtotal: subtotal.toFixed(2), item_count });
    } catch {
      setCart({ items: [], subtotal: '0.00', item_count: 0 });
    }
  };

  const fetchCartAndWishlist = useCallback(async () => {
    if (!isAuthenticated) {
      loadGuestCart();
      setWishlist([]);
      return;
    }
    setCartLoading(true);
    try {
      // Merge guest cart items on login if any
      const guestRaw = localStorage.getItem(GUEST_CART_KEY);
      if (guestRaw) {
        const guestItems = JSON.parse(guestRaw);
        localStorage.removeItem(GUEST_CART_KEY);
        for (const gi of guestItems) {
          try {
            await api.post('/cart/add/', { product_id: gi.product, quantity: gi.quantity });
          } catch {
            // Skip items that fail stock validation
          }
        }
      }

      const [cartRes, wishRes] = await Promise.all([api.get('/cart/'), api.get('/wishlist/')]);
      setCart(cartRes.data);
      setWishlist(wishRes.data.items || []);
    } catch {
      // Ignore transient errors
    } finally {
      setCartLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchCartAndWishlist();
  }, [fetchCartAndWishlist]);

  const addToCart = async (product, quantity = 1) => {
    if (!product.is_preorder && product.stock_quantity <= 0) {
      showToast('This item is currently out of stock.', 'error');
      return false;
    }

    if (!isAuthenticated) {
      const raw = localStorage.getItem(GUEST_CART_KEY);
      const items = raw ? JSON.parse(raw) : [];
      const existing = items.find((i) => i.product === product.id);
      const nextQty = (existing ? existing.quantity : 0) + quantity;
      const maxAllowed = product.is_preorder ? (product.preorder_limit || 10) : product.stock_quantity;
      if (nextQty > maxAllowed) {
        showToast(`Only ${maxAllowed} unit(s) available.`, 'error');
        return false;
      }
      if (existing) {
        existing.quantity = nextQty;
        existing.line_total = (Number(product.discounted_price) * nextQty).toFixed(2);
      } else {
        items.push({
          id: `guest-${product.id}`,
          product: product.id,
          product_detail: product,
          quantity,
          line_total: (Number(product.discounted_price) * quantity).toFixed(2),
        });
      }
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
      loadGuestCart();
      showToast(`${product.name} added to cart.`);
      return true;
    }

    try {
      const res = await api.post('/cart/add/', { product_id: product.id, quantity });
      setCart(res.data);
      showToast(`${product.name} added to cart.`);
      return true;
    } catch (err) {
      showToast(extractApiError(err, 'Could not add item to cart.'), 'error');
      return false;
    }
  };

  const updateCartQuantity = async (itemId, productId, quantity) => {
    if (!isAuthenticated) {
      const raw = localStorage.getItem(GUEST_CART_KEY);
      let items = raw ? JSON.parse(raw) : [];
      if (quantity <= 0) {
        items = items.filter((i) => i.id !== itemId);
      } else {
        items = items.map((i) => {
          if (i.id !== itemId) return i;
          const capped = Math.min(quantity, i.product_detail.stock_quantity);
          return {
            ...i,
            quantity: capped,
            line_total: (Number(i.product_detail.discounted_price) * capped).toFixed(2),
          };
        });
      }
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
      loadGuestCart();
      return;
    }

    try {
      const res = await api.patch(`/cart/items/${itemId}/`, { quantity });
      setCart(res.data);
    } catch (err) {
      showToast(extractApiError(err, 'Could not update quantity.'), 'error');
    }
  };

  const removeFromCart = async (itemId) => {
    if (!isAuthenticated) {
      const raw = localStorage.getItem(GUEST_CART_KEY);
      const items = (raw ? JSON.parse(raw) : []).filter((i) => i.id !== itemId);
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
      loadGuestCart();
      showToast('Removed from cart.', 'info');
      return;
    }

    try {
      const res = await api.delete(`/cart/items/${itemId}/`);
      setCart(res.data);
      showToast('Removed from cart.', 'info');
    } catch (err) {
      showToast(extractApiError(err, 'Failed to remove item.'), 'error');
    }
  };

  const clearCart = async () => {
    if (!isAuthenticated) {
      localStorage.removeItem(GUEST_CART_KEY);
      loadGuestCart();
      return;
    }
    const res = await api.post('/cart/clear/');
    setCart(res.data);
  };

  const isInWishlist = (productId) => wishlist.some((w) => w.product === productId);

  const toggleWishlist = async (product) => {
    if (!isAuthenticated) {
      showToast('Please sign in to save items to your wishlist.', 'info');
      return false;
    }
    try {
      if (isInWishlist(product.id)) {
        const res = await api.delete(`/wishlist/remove/${product.id}/`);
        setWishlist(res.data.items || []);
        showToast('Removed from wishlist.', 'info');
      } else {
        const res = await api.post('/wishlist/add/', { product_id: product.id });
        setWishlist(res.data.items || []);
        showToast(`${product.name} saved to wishlist.`);
      }
      return true;
    } catch (err) {
      showToast(extractApiError(err, 'Wishlist update failed.'), 'error');
      return false;
    }
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        wishlist,
        cartLoading,
        fetchCartAndWishlist,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        isInWishlist,
        toggleWishlist,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
