import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Plus, Minus, Trash2, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { assetUrl, formatINR } from '../services/api';

export default function CartDrawer() {
  const {
    cart,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartItem,
    removeCartItem,
    config,
  } = useStore();
  const navigate = useNavigate();
  const items = cart?.items || [];

  return (
    <AnimatePresence>
      {cartDrawerOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCartDrawerOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.7)',
              backdropFilter: 'blur(4px)',
              zIndex: 1400,
            }}
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            style={{
              position: 'fixed',
              top: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              maxWidth: 420,
              background: '#0C0C0C',
              borderLeft: '1px solid rgba(192,192,192,0.2)',
              zIndex: 1500,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                padding: '20px 24px',
                borderBottom: '1px solid rgba(192,192,192,0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <ShoppingBag size={18} color="#C0C0C0" />
                <span className="heading-font" style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.14em' }}>
                  YOUR BAG ({items.reduce((a, b) => a + b.quantity, 0)})
                </span>
              </div>
              <button
                onClick={() => setCartDrawerOpen(false)}
                style={{ background: 'none', border: 'none', color: '#A0A0A0', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
              {items.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 16px', color: '#A0A0A0' }}>
                  <p style={{ marginBottom: 20 }}>Your CREDO shopping bag is empty.</p>
                  <button
                    className="btn-outline"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('/shop');
                    }}
                  >
                    Explore Shop
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {items.map((item) => {
                    const p = item.variant?.product;
                    const img = p?.images?.[0]?.url;
                    const rawPrice = Number(item.variant?.price ?? p?.basePrice ?? 0);
                    const pct = Number(p?.discountPercent || 0);
                    const unit = pct > 0 ? rawPrice * (1 - pct / 100) : rawPrice;
                    return (
                      <div
                        key={item.id}
                        className="credo-surface"
                        style={{ padding: 12, display: 'flex', gap: 12 }}
                      >
                        <div
                          style={{
                            width: 72,
                            height: 90,
                            background: '#050505',
                            overflow: 'hidden',
                            flexShrink: 0,
                          }}
                        >
                          {img ? (
                            <img
                              src={assetUrl(img)}
                              alt={p?.name}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          ) : null}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Link
                            to={`/product/${p?.slug}`}
                            onClick={() => setCartDrawerOpen(false)}
                            style={{ fontWeight: 600, fontSize: 13, display: 'block' }}
                          >
                            {p?.name}
                          </Link>
                          <div style={{ fontSize: 11, color: '#A0A0A0', marginTop: 3 }}>
                            Size: {item.variant?.size} · Color: {item.variant?.color}
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 600, marginTop: 6, color: '#F5F5F5' }}>
                            {formatINR(unit, config.currency)}
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              marginTop: 10,
                            }}
                          >
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                border: '1px solid rgba(192,192,192,0.2)',
                              }}
                            >
                              <button
                                onClick={() => updateCartItem(item.id, item.quantity - 1)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: '#fff',
                                  padding: '4px 8px',
                                  cursor: 'pointer',
                                }}
                              >
                                <Minus size={12} />
                              </button>
                              <span style={{ padding: '0 8px', fontSize: 12 }}>{item.quantity}</span>
                              <button
                                onClick={() => updateCartItem(item.id, item.quantity + 1)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: '#fff',
                                  padding: '4px 8px',
                                  cursor: 'pointer',
                                }}
                              >
                                <Plus size={12} />
                              </button>
                            </div>
                            <button
                              onClick={() => removeCartItem(item.id)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#A0A0A0',
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div
                style={{
                  padding: 20,
                  borderTop: '1px solid rgba(192,192,192,0.16)',
                  background: '#151515',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: 14,
                    fontSize: 14,
                  }}
                >
                  <span style={{ color: '#A0A0A0' }}>Estimated Subtotal</span>
                  <strong className="mono-font">{formatINR(cartSubtotal, config.currency)}</strong>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <button
                    className="btn-outline"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('/cart');
                    }}
                  >
                    View Bag
                  </button>
                  <button
                    className="btn-chrome"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('/checkout');
                    }}
                  >
                    Checkout
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
