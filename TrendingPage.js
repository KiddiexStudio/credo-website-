import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Flame, SlidersHorizontal, Sparkles } from 'lucide-react';
import api, { assetUrl } from '../services/api';
import ProductCard from '../components/ProductCard';
import QuickViewModal from '../components/QuickViewModal';

export default function TrendingPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [sort, setSort] = useState('rank');
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  const loadTrending = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCategory) params.set('category', selectedCategory);
      if (selectedSize) params.set('size', selectedSize);
      if (selectedColor) params.set('color', selectedColor);
      if (sort) params.set('sort', sort);
      const res = await api.get(`/trending?${params.toString()}`);
      setProducts(res.data.products || []);
      setCategories(res.data.categories || []);
      setCampaigns(res.data.campaigns || []);
    } catch (err) {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, selectedSize, selectedColor, sort]);

  useEffect(() => {
    loadTrending();
  }, [loadTrending]);

  const allSizes = Array.from(
    new Set(products.flatMap((p) => (p.variants || []).map((v) => v.size)))
  );
  const allColors = Array.from(
    new Set(products.flatMap((p) => (p.variants || []).map((v) => v.color)))
  );

  return (
    <div>
      {/* Animated Trending Hero */}
      <section
        style={{
          padding: '64px 0 48px',
          background:
            'radial-gradient(circle at 20% 20%, rgba(192,192,192,0.15) 0%, #0C0C0C 55%, #050505 100%)',
          borderBottom: '1px solid rgba(192,192,192,0.18)',
        }}
      >
        <div className="credo-container">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '5px 12px',
                border: '1px solid rgba(192,192,192,0.35)',
                fontSize: 11,
                letterSpacing: '0.18em',
                color: '#C0C0C0',
                marginBottom: 16,
              }}
            >
              <Flame size={14} /> SIGNATURE EDIT · ADMIN-CURATED &amp; VERIFIED ACTIVITY
            </div>
            <h1 className="display-title" style={{ fontSize: 'clamp(34px, 5vw, 56px)', margin: '0 0 12px' }}>
              <span className="chrome-text">TRENDING</span> CLOTHES
            </h1>
            <p style={{ color: '#A0A0A0', maxWidth: 620, fontSize: 15, margin: 0 }}>
              Real-time spotlight ranked by admin curation, scheduled drops, and genuine storefront
              activity (views, wishlist saves, bag additions, and orders).
            </p>
          </motion.div>

          {/* Active Campaigns */}
          {campaigns.length > 0 && (
            <div style={{ marginTop: 28, display: 'grid', gap: 14 }}>
              {campaigns.map((camp) => (
                <div
                  key={camp.id}
                  className="credo-card"
                  style={{
                    padding: 20,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 16,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <span className="badge badge-chrome">
                      <Sparkles size={11} /> ACTIVE CAMPAIGN
                    </span>
                    <h3 className="heading-font" style={{ margin: '8px 0 4px', fontSize: 20 }}>
                      {camp.title}
                    </h3>
                    {camp.subtitle && (
                      <p style={{ color: '#A0A0A0', fontSize: 13, margin: 0 }}>{camp.subtitle}</p>
                    )}
                  </div>
                  {camp.bannerUrl && (
                    <img
                      src={assetUrl(camp.bannerUrl)}
                      alt={camp.title}
                      style={{ height: 72, width: 128, objectFit: 'cover', borderRadius: 4 }}
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Filters & Sorting Bar */}
      <section style={{ padding: '24px 0', borderBottom: '1px solid rgba(192,192,192,0.12)', background: '#0C0C0C' }}>
        <div
          className="credo-container"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <SlidersHorizontal size={15} color="#C0C0C0" />
            <button
              onClick={() => setSelectedCategory('')}
              className={!selectedCategory ? 'btn-chrome btn-sm' : 'btn-outline btn-sm'}
            >
              All Trending
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.slug)}
                className={selectedCategory === cat.slug ? 'btn-chrome btn-sm' : 'btn-outline btn-sm'}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {allSizes.length > 0 && (
              <select
                className="credo-select"
                style={{ width: 'auto', minWidth: 110 }}
                value={selectedSize}
                onChange={(e) => setSelectedSize(e.target.value)}
              >
                <option value="">All Sizes</option>
                {allSizes.map((s) => (
                  <option key={s} value={s}>
                    Size: {s}
                  </option>
                ))}
              </select>
            )}
            {allColors.length > 0 && (
              <select
                className="credo-select"
                style={{ width: 'auto', minWidth: 120 }}
                value={selectedColor}
                onChange={(e) => setSelectedColor(e.target.value)}
              >
                <option value="">All Colours</option>
                {allColors.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
            <select
              className="credo-select"
              style={{ width: 'auto', minWidth: 170 }}
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="rank">Trending Rank &amp; Score</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </section>

      {/* Grid */}
      <section className="section-pad">
        <div className="credo-container">
          {loading ? (
            <div className="products-grid">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="skeleton" style={{ height: 400 }} />
              ))}
            </div>
          ) : products.length > 0 ? (
            <div className="products-grid">
              {products.map((p, idx) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  onQuickView={setQuickViewProduct}
                  rankBadge={p.isTrendingPinned ? `#${idx + 1} PINNED` : `#${idx + 1} TRENDING`}
                />
              ))}
            </div>
          ) : (
            <div className="credo-surface" style={{ padding: 48, textAlign: 'center' }}>
              <h3 className="heading-font" style={{ marginTop: 0 }}>
                No active trending garments match your filter
              </h3>
              <p style={{ color: '#A0A0A0', fontSize: 14, marginBottom: 20 }}>
                Administrators can pin, rank, and schedule trending products in Admin → Trending Management.
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
                <Link to="/shop" className="btn-outline btn-sm">
                  Browse Full Shop
                </Link>
                <Link to="/admin" className="btn-chrome btn-sm">
                  Manage Trending in Admin
                </Link>
              </div>
            </div>
          )}
        </div>
      </section>

      <QuickViewModal product={quickViewProduct} onClose={() => setQuickViewProduct(null)} />
    </div>
  );
}
