import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FileText,
  Download,
  Printer,
  Eye,
  Package,
  Heart,
  MapPin,
  User as UserIcon,
  LogOut,
  Tag,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import api, { assetUrl, formatINR } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import InvoiceViewerModal, {
  downloadProtectedPdf,
  openPrintPdfWindow,
} from '../invoices/InvoiceViewerModal';

const ORDER_STEPS = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'INVOICE_GENERATED',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
];

export default function CustomerAccountPage() {
  const { user, login, register, logout, refreshUser } = useAuth();
  const { wishlist, toggleWishlist, addToCart, config } = useStore();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const activeTab = searchParams.get('tab') || 'orders';
  const redirectPath = searchParams.get('redirect');

  // Auth form states
  const [authMode, setAuthMode] = useState('login'); // login | register | forgot | reset
  const [authForm, setAuthForm] = useState({
    email: '',
    password: '',
    fullName: '',
    phone: '',
    resetToken: '',
    newPassword: '',
  });
  const [devResetToken, setDevResetToken] = useState('');

  // Account data states
  const [orders, setOrders] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [couponHistory, setCouponHistory] = useState([]);
  const [viewInvoice, setViewInvoice] = useState(null);
  const [profileForm, setProfileForm] = useState({ fullName: '', phone: '', gstin: '' });
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: 'Maharashtra',
    postalCode: '',
    country: 'India',
    gstin: '',
    isDefault: true,
  });

  const loadAccountData = useCallback(async () => {
    if (!user) return;
    setProfileForm({
      fullName: user.fullName || '',
      phone: user.phone || '',
      gstin: user.gstin || '',
    });
    try {
      const [ordRes, invRes, addrRes, coupRes] = await Promise.all([
        api.get('/orders/my'),
        api.get('/invoices/my'),
        api.get('/auth/addresses'),
        api.get('/coupons/my-history'),
      ]);
      setOrders(ordRes.data.orders || []);
      setInvoices(invRes.data.invoices || []);
      setAddresses(addrRes.data.addresses || []);
      setCouponHistory(coupRes.data.usages || []);
    } catch {
      // handled
    }
  }, [user]);

  useEffect(() => {
    loadAccountData();
  }, [loadAccountData]);

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    try {
      if (authMode === 'login') {
        const logged = await login(authForm.email, authForm.password);
        showToast(`Welcome back, ${logged.fullName}`, 'success');
        if (redirectPath) navigate(redirectPath);
      } else if (authMode === 'register') {
        const created = await register({
          email: authForm.email,
          password: authForm.password,
          fullName: authForm.fullName,
          phone: authForm.phone,
        });
        showToast(`Account created for ${created.fullName}`, 'success');
        if (redirectPath) navigate(redirectPath);
      } else if (authMode === 'forgot') {
        const res = await api.post('/auth/forgot-password', { email: authForm.email });
        showToast(res.data.message, 'info');
        if (res.data.devResetToken) {
          setDevResetToken(res.data.devResetToken);
          setAuthForm((f) => ({ ...f, resetToken: res.data.devResetToken }));
        }
        setAuthMode('reset');
      } else if (authMode === 'reset') {
        const res = await api.post('/auth/reset-password', {
          token: authForm.resetToken,
          newPassword: authForm.newPassword,
        });
        showToast(res.data.message, 'success');
        setAuthMode('login');
      }
    } catch (err) {
      showToast(err.response?.data?.error || 'Authentication error', 'error');
    }
  };

  if (!user) {
    return (
      <div className="section-pad">
        <div className="credo-container" style={{ maxWidth: 480 }}>
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            className="credo-card"
            style={{ padding: 32 }}
          >
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <img
                src="/assets/credo-logo.jpg"
                alt="CREDO"
                style={{ width: 64, height: 64, objectFit: 'contain', margin: '0 auto 10px' }}
              />
              <h1 className="display-title" style={{ margin: 0, fontSize: 24 }}>
                {authMode === 'login'
                  ? 'Client Sign In'
                  : authMode === 'register'
                  ? 'Create CREDO Account'
                  : authMode === 'forgot'
                  ? 'Forgot Password'
                  : 'Reset Password'}
              </h1>
            </div>

            <form onSubmit={handleAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {authMode === 'register' && (
                <>
                  <div>
                    <label className="credo-label">Full Name *</label>
                    <input
                      className="credo-input"
                      required
                      value={authForm.fullName}
                      onChange={(e) => setAuthForm({ ...authForm, fullName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="credo-label">Phone</label>
                    <input
                      className="credo-input"
                      value={authForm.phone}
                      onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                    />
                  </div>
                </>
              )}

              {(authMode === 'login' || authMode === 'register' || authMode === 'forgot') && (
                <div>
                  <label className="credo-label">Email *</label>
                  <input
                    type="email"
                    className="credo-input"
                    required
                    value={authForm.email}
                    onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  />
                </div>
              )}

              {(authMode === 'login' || authMode === 'register') && (
                <div>
                  <label className="credo-label">Password *</label>
                  <input
                    type="password"
                    className="credo-input"
                    required
                    minLength={8}
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  />
                </div>
              )}

              {authMode === 'reset' && (
                <>
                  {devResetToken && (
                    <div className="credo-surface" style={{ padding: 10, fontSize: 12, color: '#C0C0C0' }}>
                      Dev Reset Token: <code className="mono-font">{devResetToken}</code>
                    </div>
                  )}
                  <div>
                    <label className="credo-label">Reset Token *</label>
                    <input
                      className="credo-input"
                      required
                      value={authForm.resetToken}
                      onChange={(e) => setAuthForm({ ...authForm, resetToken: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="credo-label">New Password *</label>
                    <input
                      type="password"
                      className="credo-input"
                      required
                      minLength={8}
                      value={authForm.newPassword}
                      onChange={(e) => setAuthForm({ ...authForm, newPassword: e.target.value })}
                    />
                  </div>
                </>
              )}

              <button type="submit" className="btn-chrome" style={{ marginTop: 6 }}>
                {authMode === 'login'
                  ? 'Sign In'
                  : authMode === 'register'
                  ? 'Register'
                  : authMode === 'forgot'
                  ? 'Request Reset Token'
                  : 'Set New Password'}
              </button>
            </form>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: 18,
                fontSize: 12,
                color: '#A0A0A0',
              }}
            >
              {authMode === 'login' ? (
                <>
                  <button
                    onClick={() => setAuthMode('register')}
                    style={{ background: 'none', border: 'none', color: '#C0C0C0', cursor: 'pointer' }}
                  >
                    Create Account
                  </button>
                  <button
                    onClick={() => setAuthMode('forgot')}
                    style={{ background: 'none', border: 'none', color: '#A0A0A0', cursor: 'pointer' }}
                  >
                    Forgot Password?
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setAuthMode('login')}
                  style={{ background: 'none', border: 'none', color: '#C0C0C0', cursor: 'pointer' }}
                >
                  Back to Sign In
                </button>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      await api.put('/auth/profile', profileForm);
      await refreshUser();
      showToast('Profile updated', 'success');
    } catch (err) {
      showToast(err.response?.data?.error || 'Update failed', 'error');
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    try {
      await api.post('/auth/addresses', addrForm);
      showToast('Address saved', 'success');
      setAddrForm({ ...addrForm, line1: '', line2: '', city: '', postalCode: '' });
      loadAccountData();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not save address', 'error');
    }
  };

  const handleCancelOrder = async (orderId) => {
    const reason = window.prompt('Reason for cancellation:');
    if (!reason) return;
    try {
      const res = await api.post(`/orders/my/${orderId}/cancel`, { reason });
      showToast(res.data.message, 'info');
      loadAccountData();
    } catch (err) {
      showToast(err.response?.data?.error || 'Cancellation failed', 'error');
    }
  };

  const handleReturnRequest = async (orderId) => {
    const typeChoice = window.confirm('OK for RETURN (refund), Cancel for EXCHANGE?') ? 'RETURN' : 'EXCHANGE';
    const reason = window.prompt(`Reason for ${typeChoice.toLowerCase()}:`);
    if (!reason) return;
    try {
      await api.post(`/orders/my/${orderId}/return`, { type: typeChoice, reason });
      showToast(`${typeChoice} request submitted`, 'success');
      loadAccountData();
    } catch (err) {
      showToast(err.response?.data?.error || 'Request failed', 'error');
    }
  };

  const tabs = [
    { id: 'orders', label: 'My Orders & Invoices', icon: Package },
    { id: 'invoices', label: 'Invoices & Credit Notes', icon: FileText },
    { id: 'wishlist', label: 'Wishlist', icon: Heart },
    { id: 'addresses', label: 'Addresses', icon: MapPin },
    { id: 'coupons', label: 'Coupon History', icon: Tag },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  return (
    <div className="section-pad">
      <div className="credo-container">
        {/* Account Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 14,
            marginBottom: 28,
            paddingBottom: 20,
            borderBottom: '1px solid rgba(192,192,192,0.16)',
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: '#969696', letterSpacing: '0.16em' }}>
              CLIENT PORTAL · {user.role}
            </div>
            <h1 className="display-title" style={{ margin: '6px 0 0', fontSize: 28 }}>
              {user.fullName}
            </h1>
            <div style={{ fontSize: 13, color: '#A0A0A0' }}>{user.email}</div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            {(user.role === 'ADMIN' || user.role === 'STAFF') && (
              <Link to="/admin" className="btn-chrome btn-sm">
                Open Admin Dashboard
              </Link>
            )}
            <button
              onClick={() => {
                logout();
                navigate('/');
              }}
              className="btn-outline btn-sm"
            >
              <LogOut size={14} /> Logout
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 28 }}>
          {tabs.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSearchParams({ tab: t.id })}
                className={activeTab === t.id ? 'btn-chrome btn-sm' : 'btn-outline btn-sm'}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB: MY ORDERS & INVOICES */}
        {activeTab === 'orders' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {orders.length === 0 ? (
              <div className="credo-surface" style={{ padding: 40, textAlign: 'center' }}>
                <p style={{ color: '#A0A0A0', marginBottom: 16 }}>You have not placed any orders yet.</p>
                <Link to="/shop" className="btn-chrome btn-sm">
                  Explore Store
                </Link>
              </div>
            ) : (
              orders.map((ord) => {
                const stepIdx = ORDER_STEPS.indexOf(ord.status);
                return (
                  <div key={ord.id} className="credo-card" style={{ padding: 22 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 12,
                        borderBottom: '1px solid rgba(192,192,192,0.14)',
                        paddingBottom: 14,
                        marginBottom: 16,
                      }}
                    >
                      <div>
                        <div className="mono-font" style={{ fontSize: 16, fontWeight: 700 }}>
                          {ord.orderNumber}
                        </div>
                        <div style={{ fontSize: 12, color: '#969696' }}>
                          Placed {new Date(ord.createdAt).toLocaleString('en-IN')} · {ord.paymentMethod} ({ord.paymentStatus})
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span className="badge badge-chrome">{ord.status}</span>
                        <strong className="mono-font" style={{ fontSize: 16 }}>
                          {formatINR(ord.totalAmount, ord.currency)}
                        </strong>
                      </div>
                    </div>

                    {/* Order Tracking Stepper */}
                    {stepIdx >= 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
                        {ORDER_STEPS.map((st, idx) => (
                          <span
                            key={st}
                            className={`badge ${idx <= stepIdx ? 'badge-success' : ''}`}
                            style={{ opacity: idx <= stepIdx ? 1 : 0.45 }}
                          >
                            {st.replace('_', ' ')}
                          </span>
                        ))}
                      </div>
                    )}

                    {ord.trackingNumber && (
                      <div style={{ fontSize: 12, color: '#C0C0C0', marginBottom: 12 }}>
                        Tracking: <strong className="mono-font">{ord.courierName} {ord.trackingNumber}</strong>
                      </div>
                    )}

                    {/* Items */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                      {ord.items.map((it) => (
                        <div
                          key={it.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: 13,
                            color: '#D4D4D4',
                          }}
                        >
                          <span>
                            {it.productName} ({it.size} / {it.color}) × {it.quantity}
                          </span>
                          <span className="mono-font">{formatINR(it.totalAmount, ord.currency)}</span>
                        </div>
                      ))}
                    </div>

                    {/* Invoice & Order Actions */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      {ord.invoice ? (
                        <>
                          <button
                            className="btn-chrome btn-sm"
                            onClick={async () => {
                              const full = await api.get(`/invoices/${ord.invoice.id}`);
                              setViewInvoice(full.data.invoice);
                            }}
                          >
                            <Eye size={13} /> View Invoice ({ord.invoice.invoiceNumber})
                          </button>
                          <button
                            className="btn-outline btn-sm"
                            onClick={() =>
                              downloadProtectedPdf(
                                `/invoices/${ord.invoice.id}/pdf?format=A4`,
                                `${ord.invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`
                              )
                            }
                          >
                            <Download size={13} /> Download PDF
                          </button>
                          <button
                            className="btn-outline btn-sm"
                            onClick={() =>
                              openPrintPdfWindow(`/invoices/${ord.invoice.id}/pdf?format=A4&inline=true`)
                            }
                          >
                            <Printer size={13} /> Print
                          </button>
                        </>
                      ) : (
                        <span className="badge">Invoice pending payment/confirmation</span>
                      )}

                      {!['SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'].includes(ord.status) && (
                        <button onClick={() => handleCancelOrder(ord.id)} className="btn-outline btn-sm">
                          <XCircle size={13} /> Request Cancellation
                        </button>
                      )}

                      {['SHIPPED', 'DELIVERED'].includes(ord.status) && (
                        <button onClick={() => handleReturnRequest(ord.id)} className="btn-outline btn-sm">
                          <RotateCcw size={13} /> Return / Exchange
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB: DEDICATED INVOICES & CREDIT NOTES */}
        {activeTab === 'invoices' && (
          <div className="credo-card" style={{ padding: 20 }}>
            <h2 className="heading-font" style={{ marginTop: 0 }}>
              My Orders &amp; Invoices
            </h2>
            {invoices.length === 0 ? (
              <p style={{ color: '#A0A0A0' }}>No invoices issued for your account yet.</p>
            ) : (
              <div className="table-scroll">
                <table className="credo-table">
                  <thead>
                    <tr>
                      <th>Invoice No</th>
                      <th>Invoice Date</th>
                      <th>Order No</th>
                      <th>Payment Status</th>
                      <th>Tax</th>
                      <th>Final Amount</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="mono-font" style={{ fontWeight: 700 }}>
                          {inv.invoiceNumber}
                        </td>
                        <td>{new Date(inv.invoiceDate).toLocaleDateString('en-IN')}</td>
                        <td className="mono-font">{inv.order?.orderNumber}</td>
                        <td>
                          <span className="badge badge-chrome">{inv.paymentStatusLabel}</span>
                        </td>
                        <td className="mono-font">{formatINR(inv.totalTax, inv.currency)}</td>
                        <td className="mono-font" style={{ fontWeight: 700 }}>
                          {formatINR(inv.totalAmount, inv.currency)}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              className="btn-outline btn-sm"
                              onClick={async () => {
                                const res = await api.get(`/invoices/${inv.id}`);
                                setViewInvoice(res.data.invoice);
                              }}
                            >
                              <Eye size={12} /> View
                            </button>
                            <button
                              className="btn-chrome btn-sm"
                              onClick={() =>
                                downloadProtectedPdf(
                                  `/invoices/${inv.id}/pdf?format=A4`,
                                  `${inv.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`
                                )
                              }
                            >
                              <Download size={12} /> PDF
                            </button>
                            <button
                              className="btn-outline btn-sm"
                              onClick={() =>
                                openPrintPdfWindow(`/invoices/${inv.id}/pdf?format=A4&inline=true`)
                              }
                            >
                              <Printer size={12} /> Print
                            </button>
                            {inv.creditNotes?.map((cn) => (
                              <button
                                key={cn.id}
                                className="btn-outline btn-sm"
                                onClick={() =>
                                  downloadProtectedPdf(
                                    `/invoices/credit-notes/${cn.id}/pdf`,
                                    `${cn.creditNoteNumber}.pdf`
                                  )
                                }
                              >
                                Credit Note ({cn.creditNoteNumber})
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB: WISHLIST */}
        {activeTab === 'wishlist' && (
          <div>
            {(wishlist?.items || []).length === 0 ? (
              <div className="credo-surface" style={{ padding: 36, textAlign: 'center' }}>
                <p style={{ color: '#A0A0A0' }}>Your wishlist is empty.</p>
              </div>
            ) : (
              <div className="products-grid">
                {wishlist.items.map((wi) => {
                  const p = wi.product;
                  const firstVar = p?.variants?.find((v) => (v.inventory?.quantityAvailable || 0) > 0);
                  return (
                    <div key={wi.id} className="credo-card" style={{ padding: 14 }}>
                      <Link to={`/product/${p.slug}`}>
                        <div style={{ aspectRatio: '3 / 4', background: '#050505', marginBottom: 10 }}>
                          {p.images?.[0] && (
                            <img
                              src={assetUrl(p.images[0].url)}
                              alt={p.name}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          )}
                        </div>
                        <div className="heading-font" style={{ fontWeight: 600 }}>
                          {p.name}
                        </div>
                      </Link>
                      <div className="mono-font" style={{ margin: '6px 0 12px' }}>
                        {formatINR(p.basePrice, config.currency)}
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          disabled={!firstVar}
                          onClick={() => firstVar && addToCart(firstVar.id, 1, true)}
                          className="btn-chrome btn-sm"
                          style={{ flex: 1 }}
                        >
                          Move to Bag
                        </button>
                        <button onClick={() => toggleWishlist(p.id)} className="btn-outline btn-sm">
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: ADDRESSES */}
        {activeTab === 'addresses' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 24 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {addresses.map((a) => (
                <div key={a.id} className="credo-card" style={{ padding: 18 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <strong>{a.label}</strong>
                    {a.isDefault && <span className="badge badge-chrome">Default</span>}
                  </div>
                  <div style={{ fontSize: 13, color: '#D4D4D4' }}>
                    {a.fullName} · {a.phone}
                  </div>
                  <div style={{ fontSize: 13, color: '#A0A0A0' }}>
                    {a.line1} {a.line2}, {a.city}, {a.state} - {a.postalCode}, {a.country}
                  </div>
                  <button
                    onClick={async () => {
                      await api.delete(`/auth/addresses/${a.id}`);
                      loadAccountData();
                    }}
                    className="btn-outline btn-sm"
                    style={{ marginTop: 10 }}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddAddress} className="credo-card" style={{ padding: 20 }}>
              <h3 className="heading-font" style={{ marginTop: 0 }}>
                Add New Address
              </h3>
              <div style={{ display: 'grid', gap: 12 }}>
                <input
                  className="credo-input"
                  placeholder="Label (Home / Studio)"
                  value={addrForm.label}
                  onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                />
                <input
                  className="credo-input"
                  placeholder="Full Name *"
                  required
                  value={addrForm.fullName}
                  onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })}
                />
                <input
                  className="credo-input"
                  placeholder="Phone *"
                  required
                  value={addrForm.phone}
                  onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                />
                <input
                  className="credo-input"
                  placeholder="Address Line 1 *"
                  required
                  value={addrForm.line1}
                  onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <input
                    className="credo-input"
                    placeholder="City *"
                    required
                    value={addrForm.city}
                    onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                  />
                  <input
                    className="credo-input"
                    placeholder="State *"
                    required
                    value={addrForm.state}
                    onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <input
                    className="credo-input"
                    placeholder="PIN Code *"
                    required
                    value={addrForm.postalCode}
                    onChange={(e) => setAddrForm({ ...addrForm, postalCode: e.target.value })}
                  />
                  <input
                    className="credo-input"
                    placeholder="Country"
                    value={addrForm.country}
                    onChange={(e) => setAddrForm({ ...addrForm, country: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn-chrome btn-sm">
                  Save Address
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB: COUPON HISTORY */}
        {activeTab === 'coupons' && (
          <div className="credo-card" style={{ padding: 20 }}>
            <h3 className="heading-font" style={{ marginTop: 0 }}>
              Coupon Usage History
            </h3>
            {couponHistory.length === 0 ? (
              <p style={{ color: '#A0A0A0' }}>No coupons redeemed yet.</p>
            ) : (
              <div className="table-scroll">
                <table className="credo-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Order</th>
                      <th>Saved</th>
                      <th>Used On</th>
                    </tr>
                  </thead>
                  <tbody>
                    {couponHistory.map((cu) => (
                      <tr key={cu.id}>
                        <td className="mono-font">{cu.coupon?.code}</td>
                        <td className="mono-font">{cu.order?.orderNumber || '-'}</td>
                        <td className="mono-font">{formatINR(cu.discountAmount, config.currency)}</td>
                        <td>{new Date(cu.usedAt).toLocaleDateString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB: PROFILE */}
        {activeTab === 'profile' && (
          <form onSubmit={handleProfileSave} className="credo-card" style={{ padding: 24, maxWidth: 500 }}>
            <h3 className="heading-font" style={{ marginTop: 0 }}>
              Profile Settings
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label className="credo-label">Full Name</label>
                <input
                  className="credo-input"
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="credo-label">Phone</label>
                <input
                  className="credo-input"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                />
              </div>
              <div>
                <label className="credo-label">Customer GSTIN (for B2B Invoices)</label>
                <input
                  className="credo-input"
                  value={profileForm.gstin}
                  onChange={(e) => setProfileForm({ ...profileForm, gstin: e.target.value.toUpperCase() })}
                />
              </div>
              <button type="submit" className="btn-chrome btn-sm">
                Save Profile
              </button>
            </div>
          </form>
        )}
      </div>

      <InvoiceViewerModal invoice={viewInvoice} onClose={() => setViewInvoice(null)} />
    </div>
  );
}
