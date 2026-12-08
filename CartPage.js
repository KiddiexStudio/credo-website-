import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Minus, Trash2, Tag, ArrowRight } from 'lucide-react';
import api, { assetUrl, formatINR } from '../services/api';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';

export default function CartPage() {
  const { cart, updateCartItem, removeCartItem, config } = useStore();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [couponCode, setCouponCode] = useState(localStorage.getItem('credo_coupon') || '');
  const [preview, setPreview] = useState(null);

  const items = useMemo(() => cart?.items || [], [cart]);

  const calculatePreview = async (codeToTry = couponCode) => {
    if (items.length === 0) {
      setPreview(null);
      return;
    }
    try {
      const res = await api.post('/shop/cart/preview-totals', {
        items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
        couponCode: codeToTry.trim() || undefined,
      });
      setPreview(res.data);
      if (codeToTry.trim()) {
        localStorage.setItem('credo_coupon', codeToTry.trim().toUpperCase());
      }
    } catch (err) {
      showToast(err.response?.data?.error || 'Coupon invalid', 'error');
      localStorage.removeItem('credo_coupon');
    }
  };

  useEffect(() => {
    if (items.length > 0) {
      api
        .post('/shop/cart/preview-totals', {
          items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
          couponCode: localStorage.getItem('credo_coupon') || undefined,
        })
        .then((res) => setPreview(res.data))
        .catch(() => {});
    } else {
      setPreview(null);
    }
  }, [items]);

  return (
    <div className="section-pad">
      <div className="credo-container">
        <h1 className="display-title" style={{ fontSize: 32, marginBottom: 28 }}>
          Shopping Bag
        </h1>

        {items.length === 0 ? (
          <div className="credo-surface" style={{ padding: 48, textAlign: 'center' }}>
            <p style={{ color: '#A0A0A0', marginBottom: 20 }}>Your CREDO bag is currently empty.</p>
            <Link to="/shop" className="btn-chrome">
              Continue Shopping
            </Link>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              gap: 32,
              alignItems: 'start',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, gridColumn: 'span 1' }}>
              {items.map((item) => {
                const p = item.variant?.product;
                const img = p?.images?.[0]?.url;
                const rawPrice = Number(item.variant?.price ?? p?.basePrice ?? 0);
                const pct = Number(p?.discountPercent || 0);
                const unit = pct > 0 ? rawPrice * (1 - pct / 100) : rawPrice;

                return (
                  <div
                    key={item.id}
                    className="credo-card"
                    style={{ padding: 16, display: 'flex', gap: 16, alignItems: 'center' }}
                  >
                    <div style={{ width: 88, height: 112, background: '#050505', flexShrink: 0 }}>
                      {img && (
                        <img
                          src={assetUrl(img)}
                          alt={p?.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <Link to={`/product/${p?.slug}`} className="heading-font" style={{ fontSize: 16, fontWeight: 600 }}>
                        {p?.name}
                      </Link>
                      <div style={{ fontSize: 12, color: '#A0A0A0', marginTop: 4 }}>
                        SKU: <span className="mono-font">{item.variant?.sku}</span> · Size: {item.variant?.size} ·
                        Colour: {item.variant?.color}
                      </div>
                      <div className="mono-font" style={{ fontSize: 15, fontWeight: 700, marginTop: 8 }}>
                        {formatINR(unit, config.currency)}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 12 }}>
                        <div style={{ display: 'inline-flex', border: '1px solid rgba(192,192,192,0.25)' }}>
                          <button
                            onClick={() => updateCartItem(item.id, item.quantity - 1)}
                            style={{ background: 'none', border: 'none', color: '#fff', padding: '6px 10px', cursor: 'pointer' }}
                          >
                            <Minus size={13} />
                          </button>
                          <span style={{ padding: '6px 12px', fontSize: 13 }}>{item.quantity}</span>
                          <button
                            onClick={() => updateCartItem(item.id, item.quantity + 1)}
                            style={{ background: 'none', border: 'none', color: '#fff', padding: '6px 10px', cursor: 'pointer' }}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                        <button
                          onClick={() => removeCartItem(item.id)}
                          style={{ background: 'none', border: 'none', color: '#969696', cursor: 'pointer', display: 'inline-flex', gap: 5, fontSize: 12 }}
                        >
                          <Trash2 size={14} /> Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Summary */}
            <div className="credo-card" style={{ padding: 24 }}>
              <h3 className="heading-font" style={{ margin: '0 0 18px', fontSize: 18 }}>
                Order Summary
              </h3>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  calculatePreview(couponCode);
                }}
                style={{ display: 'flex', gap: 8, marginBottom: 18 }}
              >
                <input
                  className="credo-input"
                  placeholder="Coupon code"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                />
                <button type="submit" className="btn-outline btn-sm">
                  <Tag size={13} /> Apply
                </button>
              </form>

              {preview && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#A0A0A0' }}>Subtotal</span>
                    <span className="mono-font">{formatINR(preview.subtotal, config.currency)}</span>
                  </div>
                  {preview.productDiscount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4ADE80' }}>
                      <span>Product Discount</span>
                      <span className="mono-font">-{formatINR(preview.productDiscount, config.currency)}</span>
                    </div>
                  )}
                  {preview.couponDiscount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4ADE80' }}>
                      <span>Coupon ({preview.couponCode})</span>
                      <span className="mono-font">-{formatINR(preview.couponDiscount, config.currency)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#A0A0A0' }}>Shipping</span>
                    <span className="mono-font">
                      {preview.shippingCharge === 0 ? 'FREE' : formatINR(preview.shippingCharge, config.currency)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#A0A0A0' }}>Estimated Tax (Included/GST)</span>
                    <span className="mono-font">{formatINR(preview.taxAmount, config.currency)}</span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      borderTop: '1px solid rgba(192,192,192,0.2)',
                      paddingTop: 12,
                      marginTop: 4,
                      fontSize: 17,
                      fontWeight: 700,
                    }}
                  >
                    <span>Total</span>
                    <span className="mono-font">{formatINR(preview.totalAmount, config.currency)}</span>
                  </div>
                </div>
              )}

              <button
                onClick={() => navigate('/checkout')}
                className="btn-chrome"
                style={{ width: '100%', marginTop: 22 }}
              >
                Proceed to Checkout <ArrowRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
