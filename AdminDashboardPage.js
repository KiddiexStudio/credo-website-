import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  ShoppingBag,
  FolderTree,
  Layers,
  Flame,
  ClipboardList,
  Users,
  Ticket,
  Boxes,
  FileText,
  Printer,
  RotateCcw,
  Instagram,
  Image as ImageIcon,
  BarChart3,
  Settings,
} from 'lucide-react';
import api, { formatINR } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AdminInvoicesPanel, AdminPackagingPrintPanel } from './AdminInvoicesPanel';
import {
  AdminProductsPanel,
  AdminTrendingPanel,
  AdminInstagramBannersPanel,
} from './AdminCatalogTrendingPanel';

const SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: ShoppingBag },
  { id: 'categories', label: 'Categories', icon: FolderTree },
  { id: 'collections', label: 'Collections', icon: Layers },
  { id: 'trending', label: 'Trending Management', icon: Flame },
  { id: 'orders', label: 'Orders', icon: ClipboardList },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'coupons', label: 'Coupons', icon: Ticket },
  { id: 'inventory', label: 'Inventory', icon: Boxes },
  { id: 'invoices', label: 'Invoices', icon: FileText },
  { id: 'packaging', label: 'Invoice Printing & Packaging', icon: Printer },
  { id: 'returns', label: 'Returns & Refunds', icon: RotateCcw },
  { id: 'instagram', label: 'Instagram Management', icon: Instagram },
  { id: 'banners', label: 'Banners & Testimonials', icon: ImageIcon },
  { id: 'analytics', label: 'Analytics & Audit', icon: BarChart3 },
  { id: 'settings', label: 'Store Settings', icon: Settings },
];

export default function AdminDashboardPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const [section, setSection] = useState('dashboard');
  const [analytics, setAnalytics] = useState(null);

  const [orders, setOrders] = useState([]);
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [returns, setReturns] = useState([]);
  const [settings, setSettings] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);

  const [catForm, setCatForm] = useState({ name: '', highlight: '', description: '' });
  const [colForm, setColForm] = useState({ name: '', subtitle: '', description: '' });
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountType: 'PERCENTAGE',
    discountValue: '10',
    minOrderValue: '',
    maxDiscount: '',
    usageLimit: '',
    firstOrderOnly: false,
  });

  const loadAnalytics = useCallback(async () => {
    try {
      const res = await api.get('/admin/analytics');
      setAnalytics(res.data);
    } catch {
      // handled
    }
  }, []);

  const loadSectionData = useCallback(async () => {
    if (!isAdmin) return;
    try {
      if (section === 'dashboard' || section === 'analytics') {
        await loadAnalytics();
        if (section === 'analytics') {
          const logsRes = await api.get('/admin/audit-logs');
          setAuditLogs(logsRes.data.logs || []);
        }
      } else if (section === 'orders') {
        const res = await api.get('/admin/orders');
        setOrders(res.data.orders || []);
      } else if (section === 'categories') {
        const res = await api.get('/admin/categories');
        setCategories(res.data.categories || []);
      } else if (section === 'collections') {
        const res = await api.get('/admin/collections');
        setCollections(res.data.collections || []);
      } else if (section === 'customers') {
        const res = await api.get('/admin/customers');
        setCustomers(res.data.customers || []);
      } else if (section === 'coupons') {
        const res = await api.get('/admin/coupons');
        setCoupons(res.data.coupons || []);
      } else if (section === 'inventory') {
        const res = await api.get('/admin/inventory');
        setInventory(res.data.variants || []);
      } else if (section === 'returns') {
        const res = await api.get('/admin/returns');
        setReturns(res.data.returns || []);
      } else if (section === 'settings') {
        const res = await api.get('/admin/settings');
        setSettings(res.data.settings);
      }
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not load admin section', 'error');
    }
  }, [section, isAdmin, loadAnalytics, showToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    loadSectionData();
  }, [loadSectionData]);

  if (authLoading) {
    return (
      <div className="section-pad">
        <div className="credo-container">
          <div className="skeleton" style={{ height: 400 }} />
        </div>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="section-pad">
        <div className="credo-container" style={{ maxWidth: 500, textAlign: 'center' }}>
          <div className="credo-card" style={{ padding: 36 }}>
            <h2 className="display-title" style={{ marginTop: 0 }}>
              Admin Access Required
            </h2>
            <p style={{ color: '#A0A0A0', fontSize: 14, marginBottom: 20 }}>
              Sign in with an authorized CREDO Administrator or Staff account to access catalog,
              billing, printing, and fulfillment controls.
            </p>
            <Link to="/account?redirect=/admin" className="btn-chrome">
              Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const m = analytics?.metrics || {};

  return (
    <div style={{ minHeight: '80vh', display: 'grid', gridTemplateColumns: '260px 1fr' }} className="admin-shell">
      {/* Sidebar */}
      <aside
        style={{
          background: '#0C0C0C',
          borderRight: '1px solid rgba(192,192,192,0.16)',
          padding: '24px 14px',
        }}
      >
        <div style={{ padding: '0 10px 18px', borderBottom: '1px solid rgba(192,192,192,0.12)', marginBottom: 14 }}>
          <div style={{ fontSize: 10, color: '#969696', letterSpacing: '0.18em' }}>CREDO COMMAND</div>
          <div className="heading-font" style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
            Admin Portal
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            const active = section === s.id;
            return (
              <button
                key={s.id}
                onClick={() => setSection(s.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  border: 'none',
                  borderRadius: 4,
                  background: active ? 'rgba(192,192,192,0.14)' : 'transparent',
                  color: active ? '#FFFFFF' : '#A0A0A0',
                  cursor: 'pointer',
                  fontSize: 13,
                  textAlign: 'left',
                  fontWeight: active ? 600 : 400,
                }}
              >
                <Icon size={15} />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Content */}
      <main style={{ padding: 28, minWidth: 0 }}>
        <div style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h1 className="display-title" style={{ margin: 0, fontSize: 24 }}>
            {SECTIONS.find((s) => s.id === section)?.label}
          </h1>
          <span className="badge badge-chrome">{user.role}</span>
        </div>

        {/* 1. DASHBOARD */}
        {section === 'dashboard' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
              <Metric label="Verified Revenue" value={formatINR(m.totalRevenue || 0)} />
              <Metric label="Total Orders" value={m.totalOrders || 0} />
              <Metric label="Total Invoices" value={m.totalInvoices || 0} />
              <Metric label="Pending Print Jobs" value={m.pendingPrintJobs || 0} />
              <Metric label="Products" value={m.totalProducts || 0} />
              <Metric label="Low Stock Variants" value={m.lowStockCount || 0} />
              <Metric label="Pending Returns" value={m.pendingReturns || 0} />
              <Metric label="Customers" value={m.totalCustomers || 0} />
            </div>

            <div className="credo-card" style={{ padding: 20 }}>
              <h3 className="heading-font" style={{ marginTop: 0 }}>
                Recent Orders
              </h3>
              <div className="table-scroll">
                <table className="credo-table">
                  <thead>
                    <tr>
                      <th>Order No</th>
                      <th>Customer</th>
                      <th>Invoice</th>
                      <th>Status</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(analytics?.recentOrders || []).map((o) => (
                      <tr key={o.id}>
                        <td className="mono-font">{o.orderNumber}</td>
                        <td>{o.user?.fullName}</td>
                        <td className="mono-font">{o.invoice?.invoiceNumber || 'Pending'}</td>
                        <td>
                          <span className="badge">{o.status}</span>
                        </td>
                        <td className="mono-font">{formatINR(o.totalAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 2. PRODUCTS */}
        {section === 'products' && <AdminProductsPanel />}

        {/* 3. CATEGORIES */}
        {section === 'categories' && (
          <div style={{ display: 'grid', gap: 20 }}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.post('/admin/categories', catForm);
                showToast('Category saved', 'success');
                setCatForm({ name: '', highlight: '', description: '' });
                loadSectionData();
              }}
              className="credo-card"
              style={{ padding: 20, display: 'flex', flexWrap: 'wrap', gap: 10 }}
            >
              <input
                className="credo-input"
                style={{ flex: 1, minWidth: 160 }}
                placeholder="Category Name *"
                required
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              />
              <input
                className="credo-input"
                style={{ flex: 1, minWidth: 140 }}
                placeholder="Instagram Highlight (e.g. BOTTOMS)"
                value={catForm.highlight}
                onChange={(e) => setCatForm({ ...catForm, highlight: e.target.value })}
              />
              <input
                className="credo-input"
                style={{ flex: 2, minWidth: 200 }}
                placeholder="Description"
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
              />
              <button type="submit" className="btn-chrome btn-sm">
                Add Category
              </button>
            </form>

            <div className="credo-card" style={{ padding: 16 }}>
              <table className="credo-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Slug</th>
                    <th>Highlight</th>
                    <th>Products</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td>
                      <td className="mono-font">{c.slug}</td>
                      <td>
                        <span className="badge badge-chrome">{c.highlight || '-'}</span>
                      </td>
                      <td>{c._count?.products || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 4. COLLECTIONS */}
        {section === 'collections' && (
          <div style={{ display: 'grid', gap: 20 }}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api.post('/admin/collections', { ...colForm, isFeatured: true });
                showToast('Collection created', 'success');
                setColForm({ name: '', subtitle: '', description: '' });
                loadSectionData();
              }}
              className="credo-card"
              style={{ padding: 20, display: 'flex', flexWrap: 'wrap', gap: 10 }}
            >
              <input
                className="credo-input"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="Collection Name *"
                required
                value={colForm.name}
                onChange={(e) => setColForm({ ...colForm, name: e.target.value })}
              />
              <input
                className="credo-input"
                style={{ flex: 1, minWidth: 180 }}
                placeholder="Subtitle"
                value={colForm.subtitle}
                onChange={(e) => setColForm({ ...colForm, subtitle: e.target.value })}
              />
              <button type="submit" className="btn-chrome btn-sm">
                Add Collection
              </button>
            </form>
            <div className="credo-card" style={{ padding: 16 }}>
              <table className="credo-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Slug</th>
                    <th>Products</th>
                  </tr>
                </thead>
                <tbody>
                  {collections.map((col) => (
                    <tr key={col.id}>
                      <td>{col.name}</td>
                      <td className="mono-font">{col.slug}</td>
                      <td>{col._count?.products || 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 5. TRENDING MANAGEMENT */}
        {section === 'trending' && <AdminTrendingPanel />}

        {/* 6. ORDERS */}
        {section === 'orders' && (
          <div className="credo-card" style={{ padding: 16 }}>
            <div className="table-scroll">
              <table className="credo-table">
                <thead>
                  <tr>
                    <th>Order No</th>
                    <th>Customer</th>
                    <th>Payment</th>
                    <th>Invoice</th>
                    <th>Status</th>
                    <th>Total</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="mono-font">{o.orderNumber}</td>
                      <td>
                        {o.user?.fullName}
                        <div style={{ fontSize: 11, color: '#969696' }}>{o.user?.email}</div>
                      </td>
                      <td>
                        {o.paymentMethod}
                        <div style={{ fontSize: 11, color: '#969696' }}>{o.paymentStatus}</div>
                      </td>
                      <td className="mono-font">{o.invoice?.invoiceNumber || 'Not Issued'}</td>
                      <td>
                        <select
                          className="credo-select"
                          style={{ padding: 6, fontSize: 12 }}
                          value={o.status}
                          onChange={async (e) => {
                            try {
                              await api.put(`/admin/orders/${o.id}/status`, { status: e.target.value });
                              showToast('Order status updated', 'success');
                              loadSectionData();
                            } catch (err) {
                              showToast(err.response?.data?.error || 'Update blocked', 'error');
                            }
                          }}
                        >
                          {[
                            'PENDING',
                            'CONFIRMED',
                            'PROCESSING',
                            'INVOICE_GENERATED',
                            'PACKED',
                            'SHIPPED',
                            'DELIVERED',
                            'CANCELLED',
                            'RETURNED',
                            'REFUNDED',
                          ].map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="mono-font">{formatINR(o.totalAmount)}</td>
                      <td>
                        <span className="badge">{o.paymentStatus}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 7. CUSTOMERS */}
        {section === 'customers' && (
          <div className="credo-card" style={{ padding: 16 }}>
            <div className="table-scroll">
              <table className="credo-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>GSTIN</th>
                    <th>Orders</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td>{c.fullName}</td>
                      <td>{c.email}</td>
                      <td>{c.phone || '-'}</td>
                      <td className="mono-font">{c.gstin || '-'}</td>
                      <td>{c._count?.orders || 0}</td>
                      <td>{new Date(c.createdAt).toLocaleDateString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 8. COUPONS */}
        {section === 'coupons' && (
          <div style={{ display: 'grid', gap: 20 }}>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.post('/admin/coupons', couponForm);
                  showToast('Coupon created', 'success');
                  setCouponForm({
                    code: '',
                    discountType: 'PERCENTAGE',
                    discountValue: '10',
                    minOrderValue: '',
                    maxDiscount: '',
                    usageLimit: '',
                    firstOrderOnly: false,
                  });
                  loadSectionData();
                } catch (err) {
                  showToast(err.response?.data?.error || 'Could not create coupon', 'error');
                }
              }}
              className="credo-card"
              style={{ padding: 20 }}
            >
              <h3 className="heading-font" style={{ marginTop: 0 }}>
                Create Coupon
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                <input
                  className="credo-input"
                  required
                  placeholder="CODE *"
                  value={couponForm.code}
                  onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                />
                <select
                  className="credo-select"
                  value={couponForm.discountType}
                  onChange={(e) => setCouponForm({ ...couponForm, discountType: e.target.value })}
                >
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FIXED">Fixed Amount (INR)</option>
                </select>
                <input
                  type="number"
                  className="credo-input"
                  required
                  placeholder="Value *"
                  value={couponForm.discountValue}
                  onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })}
                />
                <input
                  type="number"
                  className="credo-input"
                  placeholder="Min Order (INR)"
                  value={couponForm.minOrderValue}
                  onChange={(e) => setCouponForm({ ...couponForm, minOrderValue: e.target.value })}
                />
                <input
                  type="number"
                  className="credo-input"
                  placeholder="Max Discount"
                  value={couponForm.maxDiscount}
                  onChange={(e) => setCouponForm({ ...couponForm, maxDiscount: e.target.value })}
                />
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={couponForm.firstOrderOnly}
                    onChange={(e) => setCouponForm({ ...couponForm, firstOrderOnly: e.target.checked })}
                  />
                  First Order Only
                </label>
              </div>
              <button type="submit" className="btn-chrome btn-sm" style={{ marginTop: 12 }}>
                Create Coupon
              </button>
            </form>

            <div className="credo-card" style={{ padding: 16 }}>
              <table className="credo-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Type &amp; Value</th>
                    <th>Min Order</th>
                    <th>Used</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {coupons.map((cp) => (
                    <tr key={cp.id}>
                      <td className="mono-font" style={{ fontWeight: 700 }}>{cp.code}</td>
                      <td>
                        {cp.discountType} ({Number(cp.discountValue)})
                      </td>
                      <td className="mono-font">{cp.minOrderValue ? formatINR(cp.minOrderValue) : '-'}</td>
                      <td>{cp.usedCount}</td>
                      <td>
                        <button
                          onClick={async () => {
                            await api.delete(`/admin/coupons/${cp.id}`);
                            loadSectionData();
                          }}
                          className="btn-outline btn-sm"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 9. INVENTORY */}
        {section === 'inventory' && (
          <div className="credo-card" style={{ padding: 16 }}>
            <table className="credo-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Variant</th>
                  <th>Available Stock</th>
                  <th>Update</th>
                </tr>
              </thead>
              <tbody>
                {inventory.map((v) => (
                  <tr key={v.id}>
                    <td className="mono-font">{v.sku}</td>
                    <td>{v.product?.name}</td>
                    <td>
                      {v.size} / {v.color}
                    </td>
                    <td className="mono-font">
                      <strong>{v.inventory?.quantityAvailable ?? 0}</strong>
                    </td>
                    <td>
                      <button
                        className="btn-outline btn-sm"
                        onClick={async () => {
                          const qty = window.prompt('New stock quantity:', String(v.inventory?.quantityAvailable ?? 0));
                          if (qty === null) return;
                          await api.put(`/admin/inventory/${v.id}`, { quantityAvailable: Number(qty) });
                          showToast('Inventory updated', 'success');
                          loadSectionData();
                        }}
                      >
                        Adjust Stock
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 10. INVOICES */}
        {section === 'invoices' && (
          <AdminInvoicesPanel metrics={m} onRefreshAnalytics={loadAnalytics} />
        )}

        {/* 11. INVOICE PRINTING & PACKAGING */}
        {section === 'packaging' && (
          <AdminPackagingPrintPanel onRefreshAnalytics={loadAnalytics} />
        )}

        {/* 12. RETURNS & REFUNDS */}
        {section === 'returns' && (
          <div className="credo-card" style={{ padding: 16 }}>
            <table className="credo-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Credit Note</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {returns.map((r) => (
                  <tr key={r.id}>
                    <td className="mono-font">{r.order?.orderNumber}</td>
                    <td>{r.user?.fullName}</td>
                    <td>{r.type}</td>
                    <td>{r.reason}</td>
                    <td>
                      <span className="badge">{r.status}</span>
                    </td>
                    <td className="mono-font">{r.creditNote?.creditNoteNumber || '-'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          className="btn-chrome btn-sm"
                          onClick={async () => {
                            await api.put(`/admin/returns/${r.id}`, {
                              status: 'REFUNDED',
                              issueCreditNote: true,
                            });
                            showToast('Return approved & Credit Note issued', 'success');
                            loadSectionData();
                          }}
                        >
                          Approve &amp; Issue Credit Note
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 13 & 14. INSTAGRAM & BANNERS */}
        {(section === 'instagram' || section === 'banners') && <AdminInstagramBannersPanel />}

        {/* 15. ANALYTICS & AUDIT */}
        {section === 'analytics' && (
          <div style={{ display: 'grid', gap: 20 }}>
            <div className="credo-card" style={{ padding: 20 }}>
              <h3 className="heading-font" style={{ marginTop: 0 }}>
                Orders by Status (Live PostgreSQL Aggregation)
              </h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                {(analytics?.ordersByStatus || []).map((g) => (
                  <div key={g.status} className="credo-surface" style={{ padding: 14, minWidth: 130 }}>
                    <div style={{ fontSize: 11, color: '#969696' }}>{g.status}</div>
                    <div className="mono-font" style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
                      {g._count._all}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="credo-card" style={{ padding: 16 }}>
              <h3 className="heading-font" style={{ marginTop: 0 }}>
                Security &amp; Billing Audit Trail
              </h3>
              <div className="table-scroll">
                <table className="credo-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Action</th>
                      <th>Entity</th>
                      <th>Actor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td style={{ fontSize: 11 }}>{new Date(log.createdAt).toLocaleString('en-IN')}</td>
                        <td className="mono-font">{log.action}</td>
                        <td>
                          {log.entityType} ({log.entityId})
                        </td>
                        <td>{log.user?.email || 'System'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 16. STORE SETTINGS */}
        {section === 'settings' && settings && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await api.put('/admin/settings', settings);
                setSettings(res.data.settings);
                showToast('Store & GST Invoice settings saved', 'success');
              } catch (err) {
                showToast(err.response?.data?.error || 'Could not save settings', 'error');
              }
            }}
            className="credo-card"
            style={{ padding: 24 }}
          >
            <h3 className="heading-font" style={{ marginTop: 0 }}>
              Business, Indian GST &amp; Automated Invoice Configuration
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <Field label="Brand Name" value={settings.brandName} onChange={(v) => setSettings({ ...settings, brandName: v })} />
              <Field label="Seller Legal Name" value={settings.legalName} onChange={(v) => setSettings({ ...settings, legalName: v })} />
              <Field label="Registered Address" value={settings.businessAddress} onChange={(v) => setSettings({ ...settings, businessAddress: v })} />
              <Field label="City" value={settings.city} onChange={(v) => setSettings({ ...settings, city: v })} />
              <Field label="State" value={settings.state} onChange={(v) => setSettings({ ...settings, state: v })} />
              <Field label="State Code (e.g. 27)" value={settings.stateCode} onChange={(v) => setSettings({ ...settings, stateCode: v })} />
              <Field label="Postal Code" value={settings.postalCode} onChange={(v) => setSettings({ ...settings, postalCode: v })} />
              <Field label="GSTIN" value={settings.gstin} onChange={(v) => setSettings({ ...settings, gstin: v })} />
              <Field label="Phone" value={settings.phone} onChange={(v) => setSettings({ ...settings, phone: v })} />
              <Field label="Support Email" value={settings.email} onChange={(v) => setSettings({ ...settings, email: v })} />
              <Field label="Website" value={settings.website} onChange={(v) => setSettings({ ...settings, website: v })} />
              <Field label="Invoice Prefix (e.g. CREDO)" value={settings.invoicePrefix} onChange={(v) => setSettings({ ...settings, invoicePrefix: v })} />
              <Field label="Financial Year (e.g. 2026-27)" value={settings.financialYear} onChange={(v) => setSettings({ ...settings, financialYear: v })} />
              <Field label="Credit Note Prefix" value={settings.creditNotePrefix} onChange={(v) => setSettings({ ...settings, creditNotePrefix: v })} />
              <Field label="Default GST Rate (%)" type="number" value={settings.defaultTaxRate} onChange={(v) => setSettings({ ...settings, defaultTaxRate: v })} />
              <Field label="Shipping Fee (INR)" type="number" value={settings.defaultShippingFee} onChange={(v) => setSettings({ ...settings, defaultShippingFee: v })} />
              <Field label="Free Shipping Threshold" type="number" value={settings.freeShippingThreshold} onChange={(v) => setSettings({ ...settings, freeShippingThreshold: v })} />
              <Field label="Authorized Signatory" value={settings.authorizedSignatory} onChange={(v) => setSettings({ ...settings, authorizedSignatory: v })} />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, marginTop: 18, fontSize: 13 }}>
              <label>
                <input
                  type="checkbox"
                  checked={settings.isGstRegistered}
                  onChange={(e) => setSettings({ ...settings, isGstRegistered: e.target.checked })}
                />{' '}
                Seller is GST Registered (Issue Tax Invoice)
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={settings.gstInclusivePricing}
                  onChange={(e) => setSettings({ ...settings, gstInclusivePricing: e.target.checked })}
                />{' '}
                Tax-Inclusive Product Pricing
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={settings.mandatoryInvoiceInParcel}
                  onChange={(e) => setSettings({ ...settings, mandatoryInvoiceInParcel: e.target.checked })}
                />{' '}
                Mandatory Printed Invoice Inside Parcel
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={settings.hidePricesOnPackingSlip}
                  onChange={(e) => setSettings({ ...settings, hidePricesOnPackingSlip: e.target.checked })}
                />{' '}
                Hide Prices on Packing Slip
              </label>
            </div>

            <div style={{ marginTop: 16 }}>
              <div className="badge badge-chrome">Online Payment Only (Prepaid Prior to Dispatch)</div>
            </div>

            <div style={{ marginTop: 16 }}>
              <label className="credo-label">Return Policy Reference (Printed on Invoice)</label>
              <textarea
                className="credo-textarea"
                rows={2}
                value={settings.returnPolicyText || ''}
                onChange={(e) => setSettings({ ...settings, returnPolicyText: e.target.value })}
              />
            </div>

            <button type="submit" className="btn-chrome" style={{ marginTop: 20 }}>
              Save Store &amp; Invoice Settings
            </button>
          </form>
        )}
      </main>

      <style>{`
        @media (max-width: 900px) {
          .admin-shell {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div className="credo-surface" style={{ padding: 16 }}>
      <div style={{ fontSize: 11, color: '#969696', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
        {label}
      </div>
      <div className="mono-font" style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>
        {value}
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text' }) {
  return (
    <div>
      <label className="credo-label">{label}</label>
      <input
        type={type}
        className="credo-input"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
