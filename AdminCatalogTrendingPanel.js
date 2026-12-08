import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Flame, RefreshCw, Trash2, Upload } from 'lucide-react';
import api, { assetUrl, formatINR } from '../services/api';
import { useToast } from '../context/ToastContext';

export function AdminProductsPanel() {
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [form, setForm] = useState({
    name: '',
    skuPrefix: '',
    categoryId: '',
    basePrice: '',
    discountPercent: '',
    hsnCode: '6203',
    taxRate: '12',
    shortDescription: '',
    description: '',
    fabricDetails: '',
    isNewArrival: true,
    isBestSeller: false,
    isTrending: false,
    imageUrl: '',
    variantSize: 'M',
    variantColor: 'Washed Black',
    variantStock: '10',
  });

  const load = useCallback(async () => {
    const [pRes, catRes, colRes] = await Promise.all([
      api.get('/admin/products'),
      api.get('/admin/categories'),
      api.get('/admin/collections'),
    ]);
    setProducts(pRes.data.products || []);
    setCategories(catRes.data.categories || []);
    setCollections(colRes.data.collections || []);
    if (catRes.data.categories?.length && !form.categoryId) {
      setForm((f) => ({ ...f, categoryId: catRes.data.categories[0].id }));
    }
  }, [form.categoryId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    try {
      const res = await api.post('/admin/upload/products', fd);
      setForm((f) => ({ ...f, imageUrl: res.data.url }));
      showToast('Product image uploaded', 'success');
    } catch {
      showToast('Image upload failed', 'error');
    }
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/products', {
        name: form.name,
        skuPrefix: form.skuPrefix,
        categoryId: form.categoryId,
        basePrice: Number(form.basePrice),
        discountPercent: form.discountPercent ? Number(form.discountPercent) : null,
        hsnCode: form.hsnCode,
        taxRate: form.taxRate ? Number(form.taxRate) : null,
        shortDescription: form.shortDescription,
        description: form.description || form.name,
        fabricDetails: form.fabricDetails,
        isNewArrival: form.isNewArrival,
        isBestSeller: form.isBestSeller,
        isTrending: form.isTrending,
        images: form.imageUrl ? [{ url: form.imageUrl, isPrimary: true }] : [],
        variants: [
          {
            size: form.variantSize,
            color: form.variantColor,
            stock: Number(form.variantStock || 0),
          },
        ],
      });
      showToast('Product created', 'success');
      setForm((f) => ({
        ...f,
        name: '',
        skuPrefix: '',
        basePrice: '',
        discountPercent: '',
        shortDescription: '',
        description: '',
        imageUrl: '',
      }));
      load();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not create product', 'error');
    }
  };

  const handleAddVariant = async (productId) => {
    const size = window.prompt('Variant Size (e.g. S, M, L, XL, 30, 32):', 'L');
    if (!size) return;
    const color = window.prompt('Variant Colour:', 'Black');
    if (!color) return;
    const stock = window.prompt('Initial Stock Quantity:', '10');
    try {
      await api.post(`/admin/products/${productId}/variants`, {
        size,
        color,
        stock: Number(stock || 0),
      });
      showToast('Variant added', 'success');
      load();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not add variant', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <form onSubmit={handleCreateProduct} className="credo-card" style={{ padding: 20 }}>
        <h3 className="heading-font" style={{ marginTop: 0 }}>
          Publish Official CREDO Product
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
          <div>
            <label className="credo-label">Product Name *</label>
            <input
              className="credo-input"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="credo-label">SKU Prefix *</label>
            <input
              className="credo-input"
              required
              placeholder="CRD-TEE-01"
              value={form.skuPrefix}
              onChange={(e) => setForm({ ...form, skuPrefix: e.target.value.toUpperCase() })}
            />
          </div>
          <div>
            <label className="credo-label">Category *</label>
            <select
              className="credo-select"
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.highlight || c.slug})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="credo-label">Price (INR) *</label>
            <input
              type="number"
              step="0.01"
              className="credo-input"
              required
              value={form.basePrice}
              onChange={(e) => setForm({ ...form, basePrice: e.target.value })}
            />
          </div>
          <div>
            <label className="credo-label">Discount %</label>
            <input
              type="number"
              step="0.01"
              className="credo-input"
              value={form.discountPercent}
              onChange={(e) => setForm({ ...form, discountPercent: e.target.value })}
            />
          </div>
          <div>
            <label className="credo-label">HSN Code</label>
            <input
              className="credo-input"
              value={form.hsnCode}
              onChange={(e) => setForm({ ...form, hsnCode: e.target.value })}
            />
          </div>
          <div>
            <label className="credo-label">GST Rate %</label>
            <input
              type="number"
              step="0.01"
              className="credo-input"
              value={form.taxRate}
              onChange={(e) => setForm({ ...form, taxRate: e.target.value })}
            />
          </div>
          <div>
            <label className="credo-label">Initial Variant Size</label>
            <input
              className="credo-input"
              value={form.variantSize}
              onChange={(e) => setForm({ ...form, variantSize: e.target.value })}
            />
          </div>
          <div>
            <label className="credo-label">Initial Variant Colour</label>
            <input
              className="credo-input"
              value={form.variantColor}
              onChange={(e) => setForm({ ...form, variantColor: e.target.value })}
            />
          </div>
          <div>
            <label className="credo-label">Initial Stock</label>
            <input
              type="number"
              className="credo-input"
              value={form.variantStock}
              onChange={(e) => setForm({ ...form, variantStock: e.target.value })}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 12 }}>
          <div>
            <label className="credo-label">Description</label>
            <textarea
              className="credo-textarea"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div>
            <label className="credo-label">Product Photo (Upload or URL)</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="credo-input"
                placeholder="/uploads/products/..."
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
              />
              <label className="btn-outline btn-sm" style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
                <Upload size={13} /> Upload
                <input type="file" accept="image/*" hidden onChange={handleImageUpload} />
              </label>
            </div>
            <div style={{ display: 'flex', gap: 14, marginTop: 10, fontSize: 12 }}>
              <label>
                <input
                  type="checkbox"
                  checked={form.isNewArrival}
                  onChange={(e) => setForm({ ...form, isNewArrival: e.target.checked })}
                />{' '}
                New Arrival
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={form.isBestSeller}
                  onChange={(e) => setForm({ ...form, isBestSeller: e.target.checked })}
                />{' '}
                Best Seller
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={form.isTrending}
                  onChange={(e) => setForm({ ...form, isTrending: e.target.checked })}
                />{' '}
                Trending
              </label>
            </div>
          </div>
        </div>

        <button type="submit" className="btn-chrome btn-sm" style={{ marginTop: 14 }}>
          <Plus size={14} /> Publish Product
        </button>
      </form>

      <div className="credo-card" style={{ padding: 16 }}>
        <h3 className="heading-font" style={{ marginTop: 0 }}>
          Catalog ({products.length}) · Collections ({collections.length})
        </h3>
        <div className="table-scroll">
          <table className="credo-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Price / HSN</th>
                <th>Variants &amp; Stock</th>
                <th>Flags</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {p.images?.[0] && (
                        <img
                          src={assetUrl(p.images[0].url)}
                          alt=""
                          style={{ width: 40, height: 50, objectFit: 'cover' }}
                        />
                      )}
                      <div>
                        <strong>{p.name}</strong>
                        <div className="mono-font" style={{ fontSize: 11, color: '#969696' }}>
                          {p.skuPrefix}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>{p.category?.name}</td>
                  <td className="mono-font">
                    {formatINR(p.basePrice)}
                    <div style={{ fontSize: 11, color: '#969696' }}>
                      HSN {p.hsnCode} · {p.taxRate ?? 'Default'}% GST
                    </div>
                  </td>
                  <td>
                    {p.variants.map((v) => (
                      <div key={v.id} style={{ fontSize: 11 }}>
                        <span className="mono-font">{v.sku}</span> ({v.size}/{v.color}):{' '}
                        <strong>{v.inventory?.quantityAvailable || 0}</strong>
                      </div>
                    ))}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {p.isTrending && <span className="badge badge-chrome">Trending</span>}
                      {p.isNewArrival && <span className="badge">New</span>}
                      {p.isBestSeller && <span className="badge">Best</span>}
                    </div>
                  </td>
                  <td>
                    <button onClick={() => handleAddVariant(p.id)} className="btn-outline btn-sm">
                      + Variant
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminTrendingPanel() {
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [campForm, setCampForm] = useState({
    title: '',
    subtitle: '',
    startsAt: '',
    endsAt: '',
  });

  const load = useCallback(async () => {
    const [pRes, cRes] = await Promise.all([
      api.get('/admin/products'),
      api.get('/trending/admin/campaigns'),
    ]);
    setProducts(pRes.data.products || []);
    setCampaigns(cRes.data.campaigns || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updateTrending = async (p, patch) => {
    try {
      await api.put(`/trending/admin/product/${p.id}`, patch);
      showToast('Trending settings updated', 'success');
      load();
    } catch {
      showToast('Failed to update trending product', 'error');
    }
  };

  const recalculate = async () => {
    try {
      const res = await api.post('/trending/admin/recalculate');
      showToast(res.data.message, 'success');
      load();
    } catch {
      showToast('Recalculation failed', 'error');
    }
  };

  const createCampaign = async (e) => {
    e.preventDefault();
    try {
      await api.post('/trending/admin/campaigns', campForm);
      showToast('Trending campaign scheduled', 'success');
      setCampForm({ title: '', subtitle: '', startsAt: '', endsAt: '' });
      load();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not create campaign', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div className="credo-surface" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <strong className="heading-font">
            <Flame size={15} /> Trending Clothes Manager
          </strong>
          <div style={{ fontSize: 12, color: '#A0A0A0' }}>
            Select, rank, pin, schedule trending products, or recalculate scores from genuine views/wishlist/cart/orders.
          </div>
        </div>
        <button onClick={recalculate} className="btn-chrome btn-sm">
          <RefreshCw size={13} /> Recalculate Genuine Scores
        </button>
      </div>

      <div className="credo-card" style={{ padding: 16 }}>
        <div className="table-scroll">
          <table className="credo-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Trending</th>
                <th>Pinned</th>
                <th>Rank</th>
                <th>Genuine Activity Score</th>
                <th>Schedule</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                    <div className="mono-font" style={{ fontSize: 11, color: '#969696' }}>
                      {p.skuPrefix}
                    </div>
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={p.isTrending}
                      onChange={(e) => updateTrending(p, { isTrending: e.target.checked })}
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={p.isTrendingPinned}
                      onChange={(e) => updateTrending(p, { isTrendingPinned: e.target.checked })}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="credo-input"
                      style={{ width: 70, padding: 6 }}
                      defaultValue={p.trendingRank ?? ''}
                      onBlur={(e) =>
                        updateTrending(p, {
                          trendingRank: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                    />
                  </td>
                  <td className="mono-font" style={{ fontSize: 12 }}>
                    Score: <strong>{Number(p.trendingScore?.computedScore || 0)}</strong>
                    <div style={{ fontSize: 11, color: '#969696' }}>
                      V:{p.trendingScore?.viewsCount || 0} · W:{p.trendingScore?.wishlistCount || 0} · C:
                      {p.trendingScore?.cartAddCount || 0} · O:{p.trendingScore?.purchaseCount || 0}
                    </div>
                  </td>
                  <td>
                    <button
                      className="btn-outline btn-sm"
                      onClick={() => {
                        const start = window.prompt('Start ISO date (blank to clear):', '');
                        const end = window.prompt('End ISO date (blank to clear):', '');
                        updateTrending(p, {
                          trendingStartAt: start || null,
                          trendingEndAt: end || null,
                        });
                      }}
                    >
                      Set Dates
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={createCampaign} className="credo-card" style={{ padding: 20 }}>
        <h4 className="heading-font" style={{ marginTop: 0 }}>
          Schedule Trending Campaign
        </h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
          <input
            className="credo-input"
            placeholder="Campaign Title *"
            required
            value={campForm.title}
            onChange={(e) => setCampForm({ ...campForm, title: e.target.value })}
          />
          <input
            className="credo-input"
            placeholder="Subtitle"
            value={campForm.subtitle}
            onChange={(e) => setCampForm({ ...campForm, subtitle: e.target.value })}
          />
          <input
            type="datetime-local"
            className="credo-input"
            required
            value={campForm.startsAt}
            onChange={(e) => setCampForm({ ...campForm, startsAt: e.target.value })}
          />
          <input
            type="datetime-local"
            className="credo-input"
            required
            value={campForm.endsAt}
            onChange={(e) => setCampForm({ ...campForm, endsAt: e.target.value })}
          />
        </div>
        <button type="submit" className="btn-outline btn-sm" style={{ marginTop: 12 }}>
          Schedule Campaign
        </button>
        {campaigns.length > 0 && (
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {campaigns.map((c) => (
              <div key={c.id} className="credo-surface" style={{ padding: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>
                  <strong>{c.title}</strong> ({new Date(c.startsAt).toLocaleDateString()} –{' '}
                  {new Date(c.endsAt).toLocaleDateString()})
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await api.delete(`/trending/admin/campaigns/${c.id}`);
                    load();
                  }}
                  className="btn-outline btn-sm"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}

export function AdminInstagramBannersPanel() {
  const { showToast } = useToast();
  const [posts, setPosts] = useState([]);
  const [banners, setBanners] = useState([]);
  const [testimonials, setTestimonials] = useState([]);
  const [postForm, setPostForm] = useState({
    mediaUrl: '',
    caption: '',
    permalink: 'https://www.instagram.com/credo__clothing_/',
    taggedSkus: '',
    isReel: false,
  });
  const [bannerForm, setBannerForm] = useState({
    title: '',
    subtitle: '',
    imageUrl: '',
    placement: 'HERO',
  });
  const [testForm, setTestForm] = useState({ author: '', location: '', quote: '', rating: 5 });

  const load = useCallback(async () => {
    const [p, b, t] = await Promise.all([
      api.get('/admin/social'),
      api.get('/admin/banners'),
      api.get('/admin/testimonials'),
    ]);
    setPosts(p.data.posts || []);
    setBanners(b.data.banners || []);
    setTestimonials(t.data.testimonials || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const uploadImg = async (e, type, cb) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    const res = await api.post(`/admin/upload/${type}`, fd);
    cb(res.data.url);
    showToast('Uploaded image', 'success');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Instagram / Shop the Look */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await api.post('/admin/social', {
            ...postForm,
            mediaType: postForm.isReel ? 'REEL' : 'IMAGE',
            taggedSkus: postForm.taggedSkus
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
          });
          showToast('Instagram lookbook post added', 'success');
          setPostForm({ ...postForm, mediaUrl: '', caption: '', taggedSkus: '' });
          load();
        }}
        className="credo-card"
        style={{ padding: 20 }}
      >
        <h3 className="heading-font" style={{ marginTop: 0 }}>
          Instagram &amp; Shop This Look (@credo__clothing_)
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="credo-input"
              required
              placeholder="Media URL or upload"
              value={postForm.mediaUrl}
              onChange={(e) => setPostForm({ ...postForm, mediaUrl: e.target.value })}
            />
            <label className="btn-outline btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={13} />
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => uploadImg(e, 'social', (url) => setPostForm((f) => ({ ...f, mediaUrl: url })))}
              />
            </label>
          </div>
          <input
            className="credo-input"
            placeholder="Caption"
            value={postForm.caption}
            onChange={(e) => setPostForm({ ...postForm, caption: e.target.value })}
          />
          <input
            className="credo-input"
            placeholder="Tagged SKUs (comma separated)"
            value={postForm.taggedSkus}
            onChange={(e) => setPostForm({ ...postForm, taggedSkus: e.target.value })}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={postForm.isReel}
              onChange={(e) => setPostForm({ ...postForm, isReel: e.target.checked })}
            />
            Mark as Reel
          </label>
        </div>
        <button type="submit" className="btn-chrome btn-sm" style={{ marginTop: 12 }}>
          Add Lookbook Post
        </button>

        {posts.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12, marginTop: 16 }}>
            {posts.map((p) => (
              <div key={p.id} className="credo-surface" style={{ padding: 8 }}>
                <img src={assetUrl(p.mediaUrl)} alt="" style={{ width: '100%', height: 140, objectFit: 'cover' }} />
                <button
                  type="button"
                  onClick={async () => {
                    await api.delete(`/admin/social/${p.id}`);
                    load();
                  }}
                  className="btn-outline btn-sm"
                  style={{ width: '100%', marginTop: 6 }}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Banners */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await api.post('/admin/banners', bannerForm);
          showToast('Banner created', 'success');
          setBannerForm({ title: '', subtitle: '', imageUrl: '', placement: 'HERO' });
          load();
        }}
        className="credo-card"
        style={{ padding: 20 }}
      >
        <h3 className="heading-font" style={{ marginTop: 0 }}>
          Campaign Banners
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
          <input
            className="credo-input"
            required
            placeholder="Banner Title"
            value={bannerForm.title}
            onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })}
          />
          <input
            className="credo-input"
            placeholder="Subtitle"
            value={bannerForm.subtitle}
            onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="credo-input"
              required
              placeholder="Image URL"
              value={bannerForm.imageUrl}
              onChange={(e) => setBannerForm({ ...bannerForm, imageUrl: e.target.value })}
            />
            <label className="btn-outline btn-sm" style={{ cursor: 'pointer' }}>
              <Upload size={13} />
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => uploadImg(e, 'banners', (url) => setBannerForm((f) => ({ ...f, imageUrl: url })))}
              />
            </label>
          </div>
        </div>
        <button type="submit" className="btn-outline btn-sm" style={{ marginTop: 12 }}>
          Save Banner
        </button>
        {banners.length > 0 && (
          <div style={{ marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {banners.map((b) => (
              <div key={b.id} className="credo-surface" style={{ padding: 10 }}>
                <strong>{b.title}</strong> ({b.placement}){' '}
                <button
                  type="button"
                  onClick={async () => {
                    await api.delete(`/admin/banners/${b.id}`);
                    load();
                  }}
                  className="btn-outline btn-sm"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Testimonials */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await api.post('/admin/testimonials', testForm);
          showToast('Testimonial added', 'success');
          setTestForm({ author: '', location: '', quote: '', rating: 5 });
          load();
        }}
        className="credo-card"
        style={{ padding: 20 }}
      >
        <h3 className="heading-font" style={{ marginTop: 0 }}>
          Customer Testimonials
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
          <input
            className="credo-input"
            required
            placeholder="Author Name"
            value={testForm.author}
            onChange={(e) => setTestForm({ ...testForm, author: e.target.value })}
          />
          <input
            className="credo-input"
            placeholder="City / Location"
            value={testForm.location}
            onChange={(e) => setTestForm({ ...testForm, location: e.target.value })}
          />
          <input
            className="credo-input"
            required
            placeholder="Quote"
            value={testForm.quote}
            onChange={(e) => setTestForm({ ...testForm, quote: e.target.value })}
          />
        </div>
        <button type="submit" className="btn-outline btn-sm" style={{ marginTop: 12 }}>
          Add Testimonial
        </button>
        {testimonials.map((t) => (
          <div key={t.id} style={{ marginTop: 10, fontSize: 13 }}>
            {t.author}: “{t.quote}”{' '}
            <button
              type="button"
              onClick={async () => {
                await api.delete(`/admin/testimonials/${t.id}`);
                load();
              }}
              className="btn-outline btn-sm"
            >
              Delete
            </button>
          </div>
        ))}
      </form>
    </div>
  );
}
