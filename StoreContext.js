import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [config, setConfig] = useState({
    brandName: 'CREDO',
    announcementText: 'CREDO — OFFICIAL BLACK & CHROME STREETWEAR — AUTOMATED GST INVOICING & TRACKED DISPATCH',
    currency: 'INR',
    defaultShippingFee: 150,
    freeShippingThreshold: 2999,
    codEnabled: false,
    instagramHandle: '@credo__clothing_',
    instagramUrl: 'https://www.instagram.com/credo__clothing_/',
  });
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [cart, setCart] = useState({ items: [] });
  const [wishlist, setWishlist] = useState({ items: [] });
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [recentlyViewed, setRecentlyViewed] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('credo_recent') || '[]');
    } catch {
      return [];
    }
  });

  const loadBootstrap = useCallback(async () => {
    try {
      const [cfgRes, catRes, colRes] = await Promise.all([
        api.get('/catalog/storefront-config'),
        api.get('/catalog/categories'),
        api.get('/catalog/collections'),
      ]);
      setConfig((prev) => ({ ...prev, ...cfgRes.data }));
      setCategories(catRes.data.categories || []);
      setCollections(colRes.data.collections || []);
    } catch (e) {
      // Keep defaults on initial boot
    }
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      const res = await api.get('/shop/cart');
      setCart(res.data.cart || { items: [] });
    } catch {
      setCart({ items: [] });
    }
  }, []);

  const refreshWishlist = useCallback(async () => {
    if (!user) {
      setWishlist({ items: [] });
      return;
    }
    try {
      const res = await api.get('/shop/wishlist');
      setWishlist(res.data.wishlist || { items: [] });
    } catch {
      setWishlist({ items: [] });
    }
  }, [user]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    refreshCart();
    refreshWishlist();
  }, [user, refreshCart, refreshWishlist]);

  const addToCart = async (variantId, quantity = 1, openDrawer = true) => {
    try {
      const res = await api.post('/shop/cart/items', { variantId, quantity });
      setCart(res.data.cart);
      if (openDrawer) setCartDrawerOpen(true);
      showToast('Added to bag', 'success');
      return res.data.cart;
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not add item to bag', 'error');
      throw err;
    }
  };

  const updateCartItem = async (itemId, quantity) => {
    try {
      const res = await api.put(`/shop/cart/items/${itemId}`, { quantity });
      setCart(res.data.cart);
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not update quantity', 'error');
    }
  };

  const removeCartItem = async (itemId) => {
    try {
      const res = await api.delete(`/shop/cart/items/${itemId}`);
      setCart(res.data.cart);
      showToast('Removed from bag', 'info');
    } catch (err) {
      showToast('Could not remove item', 'error');
    }
  };

  const toggleWishlist = async (productId) => {
    if (!user) {
      showToast('Sign in to save items to your wishlist', 'info');
      return false;
    }
    try {
      const res = await api.post('/shop/wishlist/toggle', { productId });
      setWishlist(res.data.wishlist);
      showToast(res.data.added ? 'Saved to wishlist' : 'Removed from wishlist', 'success');
      return res.data.added;
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not update wishlist', 'error');
      return false;
    }
  };

  const isWishlisted = (productId) =>
    Boolean(wishlist?.items?.some((it) => it.productId === productId));

  const trackRecentlyViewed = useCallback((product) => {
    if (!product?.id) return;
    setRecentlyViewed((prev) => {
      const filtered = prev.filter((p) => p.id !== product.id);
      const next = [product, ...filtered].slice(0, 8);
      localStorage.setItem('credo_recent', JSON.stringify(next));
      return next;
    });
  }, []);

  const cartCount = (cart?.items || []).reduce((acc, it) => acc + it.quantity, 0);
  const cartSubtotal = (cart?.items || []).reduce((acc, it) => {
    const rawPrice = Number(it.variant?.price ?? it.variant?.product?.basePrice ?? 0);
    const pct = Number(it.variant?.product?.discountPercent || 0);
    const effective = pct > 0 ? rawPrice * (1 - pct / 100) : rawPrice;
    return acc + effective * it.quantity;
  }, 0);

  return (
    <StoreContext.Provider
      value={{
        config,
        categories,
        collections,
        cart,
        cartCount,
        cartSubtotal,
        wishlist,
        cartDrawerOpen,
        setCartDrawerOpen,
        recentlyViewed,
        loadBootstrap,
        refreshCart,
        refreshWishlist,
        addToCart,
        updateCartItem,
        removeCartItem,
        toggleWishlist,
        isWishlisted,
        trackRecentlyViewed,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  return useContext(StoreContext);
}
