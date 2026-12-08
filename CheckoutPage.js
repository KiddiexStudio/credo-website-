import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, Tag } from 'lucide-react';
import api, { formatINR } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

export default function CheckoutPage() {
  const { user } = useAuth();
  const { cart, refreshCart, config } = useStore();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const items = cart?.items || [];
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [address, setAddress] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    line1: '',
    line2: '',
    city: '',
    state: 'Maharashtra',
    postalCode: '',
    country: 'India',
    gstin: user?.gstin || '',
  });
  const [couponCode, setCouponCode] = useState(localStorage.getItem('credo_coupon') || '');
  const [paymentMethod, setPaymentMethod] = useState(
    config.stripeEnabled && !config.razorpayEnabled ? 'STRIPE' : 'RAZORPAY'
  );
  const [preview, setPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setAddress((prev) => ({
        ...prev,
        fullName: prev.fullName || user.fullName,
        phone: prev.phone || user.phone || '',
        gstin: prev.gstin || user.gstin || '',
      }));
      api
        .get('/auth/addresses')
        .then((res) => {
          const addrs = res.data.addresses || [];
          setSavedAddresses(addrs);
          const def = addrs.find((a) => a.isDefault) || addrs[0];
          if (def) {
            setAddress({
              fullName: def.fullName,
              phone: def.phone,
              line1: def.line1,
              line2: def.line2 || '',
              city: def.city,
              state: def.state,
              postalCode: def.postalCode,
              country: def.country,
              gstin: def.gstin || user.gstin || '',
            });
          }
        })
        .catch(() => {});
    }
  }, [user]);

  const recalc = async (code = couponCode) => {
    if (items.length === 0) return;
    try {
      const res = await api.post('/shop/cart/preview-totals', {
        items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
        couponCode: code.trim() || undefined,
        shippingAddress: address,
      });
      setPreview(res.data);
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not calculate totals', 'error');
    }
  };

  useEffect(() => {
    if (items.length > 0) {
      recalc(couponCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, address.state, address.country]);

  if (!user) {
    return (
      <div className="section-pad">
        <div className="credo-container" style={{ maxWidth: 520, textAlign: 'center' }}>
          <div className="credo-card" style={{ padding: 36 }}>
            <Lock size={28} color="#C0C0C0" style={{ margin: '0 auto 12px' }} />
            <h2 className="display-title" style={{ margin: '0 0 10px' }}>
              Sign In to Checkout
            </h2>
            <p style={{ color: '#A0A0A0', fontSize: 14, marginBottom: 22 }}>
              Sign in or create a CREDO account so your order, GST invoice PDF, and tracking history
              are linked securely to your profile.
            </p>
            <Link to="/account?redirect=/checkout" className="btn-chrome">
              Sign In / Register
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="section-pad">
        <div className="credo-container" style={{ textAlign: 'center' }}>
          <h2 className="display-title">Your Bag is Empty</h2>
          <Link to="/shop" className="btn-chrome">
            Browse CREDO Store
          </Link>
        </div>
      </div>
    );
  }

  const handleCheckout = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/orders/checkout', {
        items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
        shippingAddress: address,
        billingAddress: address,
        paymentMethod,
        couponCode: couponCode.trim() || undefined,
        customerGstNumber: address.gstin || undefined,
      });

      const { order, gatewayPayload } = res.data;

      if (paymentMethod === 'RAZORPAY' && gatewayPayload) {
        if (!window.Razorpay) {
          showToast('Razorpay SDK not loaded. Check internet connection.', 'error');
          setSubmitting(false);
          return;
        }
        const rzp = new window.Razorpay({
          key: gatewayPayload.keyId,
          amount: gatewayPayload.amount,
          currency: gatewayPayload.currency,
          name: 'CREDO',
          description: `Order ${order.orderNumber}`,
          order_id: gatewayPayload.orderId,
          prefill: {
            name: address.fullName,
            email: user.email,
            contact: address.phone,
          },
          theme: { color: '#050505' },
          handler: async (response) => {
            try {
              await api.post('/payments/razorpay/verify', {
                orderId: order.id,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              });
              localStorage.removeItem('credo_coupon');
              await refreshCart();
              showToast(`Payment verified & Invoice issued for ${order.orderNumber}!`, 'success');
              navigate(`/account?tab=orders&order=${order.orderNumber}`);
            } catch (vErr) {
              showToast(vErr.response?.data?.error || 'Payment verification failed', 'error');
            }
          },
          modal: {
            ondismiss: async () => {
              await api.post(`/payments/${order.id}/fail`, { reason: 'Checkout dismissed by customer' });
              showToast('Payment was cancelled. Inventory restored.', 'error');
            },
          },
        });
        rzp.open();
      }
    } catch (err) {
      showToast(err.response?.data?.error || 'Checkout failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="section-pad">
      <div className="credo-container">
        <h1 className="display-title" style={{ fontSize: 30, marginBottom: 28 }}>
          Secure Checkout
        </h1>

        <form
          onSubmit={handleCheckout}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 32,
            alignItems: 'start',
          }}
        >
          {/* Left: Shipping & Payment */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {savedAddresses.length > 0 && (
              <div className="credo-surface" style={{ padding: 18 }}>
                <div className="credo-label">Saved Addresses</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {savedAddresses.map((sa) => (
                    <button
                      type="button"
                      key={sa.id}
                      onClick={() =>
                        setAddress({
                          fullName: sa.fullName,
                          phone: sa.phone,
                          line1: sa.line1,
                          line2: sa.line2 || '',
                          city: sa.city,
                          state: sa.state,
                          postalCode: sa.postalCode,
                          country: sa.country,
                          gstin: sa.gstin || '',
                        })
                      }
                      className="btn-outline btn-sm"
                    >
                      {sa.label}: {sa.city}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="credo-card" style={{ padding: 24 }}>
              <h3 className="heading-font" style={{ margin: '0 0 16px' }}>
                Delivery &amp; Billing Details
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
                <div>
                  <label className="credo-label">Full Name *</label>
                  <input
                    className="credo-input"
                    required
                    value={address.fullName}
                    onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="credo-label">Phone Number *</label>
                  <input
                    className="credo-input"
                    required
                    value={address.phone}
                    onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ marginTop: 14 }}>
                <label className="credo-label">Address Line 1 *</label>
                <input
                  className="credo-input"
                  required
                  value={address.line1}
                  onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                />
              </div>
              <div style={{ marginTop: 14 }}>
                <label className="credo-label">Address Line 2</label>
                <input
                  className="credo-input"
                  value={address.line2}
                  onChange={(e) => setAddress({ ...address, line2: e.target.value })}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 14, marginTop: 14 }}>
                <div>
                  <label className="credo-label">City *</label>
                  <input
                    className="credo-input"
                    required
                    value={address.city}
                    onChange={(e) => setAddress({ ...address, city: e.target.value })}
                  />
                </div>
                <div>
                  <label className="credo-label">State *</label>
                  {address.country === 'India' ? (
                    <select
                      className="credo-select"
                      value={address.state}
                      onChange={(e) => setAddress({ ...address, state: e.target.value })}
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="credo-input"
                      required
                      value={address.state}
                      onChange={(e) => setAddress({ ...address, state: e.target.value })}
                    />
                  )}
                </div>
                <div>
                  <label className="credo-label">PIN / Postal Code *</label>
                  <input
                    className="credo-input"
                    required
                    value={address.postalCode}
                    onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginTop: 14 }}>
                <div>
                  <label className="credo-label">Country</label>
                  <input
                    className="credo-input"
                    value={address.country}
                    onChange={(e) => setAddress({ ...address, country: e.target.value })}
                  />
                </div>
                <div>
                  <label className="credo-label">Customer GSTIN (Optional)</label>
                  <input
                    className="credo-input"
                    placeholder="For B2B GST Invoice"
                    value={address.gstin}
                    onChange={(e) => setAddress({ ...address, gstin: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>
            </div>

            <div className="credo-card" style={{ padding: 24 }}>
              <h3 className="heading-font" style={{ margin: '0 0 14px' }}>
                Online Payment Method (Prepaid Only)
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label className="credo-surface" style={{ padding: 14, display: 'flex', gap: 10, cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="payMethod"
                    checked={paymentMethod === 'RAZORPAY'}
                    onChange={() => setPaymentMethod('RAZORPAY')}
                  />
                  <div>
                    <strong>Razorpay (UPI, Cards, Netbanking)</strong>
                    <div style={{ fontSize: 12, color: '#A0A0A0' }}>
                      Verified online payment prior to dispatch &amp; immediate invoice PDF
                    </div>
                  </div>
                </label>

                {config.stripeEnabled && (
                  <label className="credo-surface" style={{ padding: 14, display: 'flex', gap: 10, cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="payMethod"
                      checked={paymentMethod === 'STRIPE'}
                      onChange={() => setPaymentMethod('STRIPE')}
                    />
                    <div>
                      <strong>Stripe (International Cards)</strong>
                      <div style={{ fontSize: 12, color: '#A0A0A0' }}>
                        Verified international online payment prior to dispatch
                      </div>
                    </div>
                  </label>
                )}

                {!config.razorpayEnabled && !config.stripeEnabled && (
                  <div style={{ fontSize: 12, color: '#FBBF24' }}>
                    Online payment gateway keys (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) must be configured in server{' '}
                    <code>.env</code> to complete checkout. Cash on Delivery is disabled.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Order Totals */}
          <div className="credo-card" style={{ padding: 24 }}>
            <h3 className="heading-font" style={{ margin: '0 0 16px' }}>
              Order Summary ({items.length} line{items.length === 1 ? '' : 's'})
            </h3>

            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              <input
                className="credo-input"
                placeholder="Coupon code"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              />
              <button type="button" onClick={() => recalc(couponCode)} className="btn-outline btn-sm">
                <Tag size={13} /> Apply
              </button>
            </div>

            {preview && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#A0A0A0' }}>Subtotal</span>
                  <span className="mono-font">{formatINR(preview.subtotal, config.currency)}</span>
                </div>
                {preview.productDiscount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#4ADE80' }}>
                    <span>Product Discounts</span>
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
                  <span style={{ color: '#A0A0A0' }}>Taxable Value</span>
                  <span className="mono-font">{formatINR(preview.taxableAmount, config.currency)}</span>
                </div>
                {preview.cgstAmount > 0 && (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#A0A0A0' }}>CGST</span>
                      <span className="mono-font">{formatINR(preview.cgstAmount, config.currency)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#A0A0A0' }}>SGST</span>
                      <span className="mono-font">{formatINR(preview.sgstAmount, config.currency)}</span>
                    </div>
                  </>
                )}
                {preview.igstAmount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#A0A0A0' }}>IGST</span>
                    <span className="mono-font">{formatINR(preview.igstAmount, config.currency)}</span>
                  </div>
                )}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    borderTop: '1px solid rgba(192,192,192,0.2)',
                    paddingTop: 12,
                    fontSize: 18,
                    fontWeight: 700,
                  }}
                >
                  <span>Payable Total</span>
                  <span className="mono-font">{formatINR(preview.totalAmount, config.currency)}</span>
                </div>
                <div style={{ fontSize: 11, color: '#969696' }}>
                  Supply Type: {preview.supplyType} · Place of Supply: {preview.placeOfSupply}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || (!config.razorpayEnabled && !config.stripeEnabled)}
              className="btn-chrome"
              style={{ width: '100%', marginTop: 22 }}
            >
              <ShieldCheck size={16} /> {submitting ? 'Processing...' : 'Pay Online & Generate Invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
