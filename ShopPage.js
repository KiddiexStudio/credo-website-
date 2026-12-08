import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { SlidersHorizontal, Search } from 'lucide-react';
import api from '../services/api';
import { useStore } from '../context/StoreContext';
import ProductCard from '../components/ProductCard';
import QuickViewModal from '../components/QuickViewModal';

export default function ShopPage() {
  const { slug, collectionSlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { categories, collections } = useStore();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 1 });
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  const q = searchParams.get('q') || '';
  const newArrival = searchParams.get('newArrival') === 'true';
  const bestSeller = searchParams.get('bestSeller') === 'true';
  const size = searchParams.get('size') || '';
  const color = searchParams.get('color') || '';
  const sort = searchParams.get('sort') || 'newest';
  const page = Number(searchParams.get('page') || 1);

  const [searchInput, setSearchInput] = useState(q);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (slug) params.set('category', slug);
      if (collectionSlug) params.set('collection', collectionSlug);
      if (newArrival) params.set('newArrival', 'true');
      if (bestSeller) params.set('bestSeller', 'true');
      if (size) params.set('size', size);
      if (color) params.set('color', color);
      params.set('sort', sort);
      params.set('page', String(page));

      const res = await api.get(`/catalog/products?${params.toString()}`);
      setProducts(res.data.products || []);
      setPagination(res.data.pagination || { total: 0, page: 1, pages: 1 });
    } catch {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [q, slug, collectionSlug, newArrival, bestSeller, size, color, sort, page]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const updateParam = (key, val) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set(key, val);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const activeCategory = categories.find((c) => c.slug === slug);
  const activeCollection = collections.find((c) => c.slug === collectionSlug);

  let pageTitle = 'ALL CLOTHING';
  if (activeCategory) pageTitle = activeCategory.name.toUpperCase();
  else if (activeCollection) pageTitle = activeCollection.name.toUpperCase();
  else if (newArrival) pageTitle = 'NEW ARRIVALS';
  else if (bestSeller) pageTitle = 'BEST SELLERS';
  else if (q) pageTitle = `SEARCH: "${q.toUpperCase()}"`;

  return (
    <div className="section-pad">
      <div className="credo-container">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: 16,
            paddingBottom: 24,
            borderBottom: '1px solid rgba(192,192,192,0.16)',
            marginBottom: 24,
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: '#969696', letterSpacing: '0.16em' }}>
              CREDO ARCHIVE · {pagination.total} ITEM{pagination.total === 1 ? '' : 'S'}
            </div>
            <h1 className="display-title" style={{ margin: '6px 0 0', fontSize: 'clamp(26px, 4vw, 40px)' }}>
              {pageTitle}
            </h1>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateParam('q', searchInput.trim());
            }}
            style={{ display: 'flex', gap: 8, width: '100%', maxWidth: 360 }}
          >
            <input
              className="credo-input"
              placeholder="Search garments or SKU..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <button type="submit" className="btn-outline btn-sm">
              <Search size={14} />
            </button>
          </form>
        </div>

        {/* Category Pills & Sorting */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 28,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <SlidersHorizontal size={15} color="#C0C0C0" />
            <Link to="/shop" className={!slug && !collectionSlug ? 'btn-chrome btn-sm' : 'btn-outline btn-sm'}>
              All
            </Link>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                className={slug === cat.slug ? 'btn-chrome btn-sm' : 'btn-outline btn-sm'}
              >
                {cat.highlight || cat.name}
              </Link>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              className="credo-input"
              style={{ width: 110, padding: '7px 10px', fontSize: 12 }}
              placeholder="Size (S/M/L)"
              value={size}
              onChange={(e) => updateParam('size', e.target.value)}
            />
            <input
              className="credo-input"
              style={{ width: 120, padding: '7px 10px', fontSize: 12 }}
              placeholder="Colour"
              value={color}
              onChange={(e) => updateParam('color', e.target.value)}
            />
            <select
              className="credo-select"
              style={{ width: 'auto', padding: '7px 12px', fontSize: 12 }}
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
            >
              <option value="newest">Newest First</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="name_asc">Name: A-Z</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="products-grid">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div key={n} className="skeleton" style={{ height: 390 }} />
            ))}
          </div>
        ) : products.length > 0 ? (
          <>
            <div className="products-grid">
              {products.map((p) => (
                <ProductCard key={p.id} product={p} onQuickView={setQuickViewProduct} />
              ))}
            </div>

            {pagination.pages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 40 }}>
                {Array.from({ length: pagination.pages }).map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => updateParam('page', String(idx + 1))}
                    className={page === idx + 1 ? 'btn-chrome btn-sm' : 'btn-outline btn-sm'}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="credo-surface" style={{ padding: 48, textAlign: 'center' }}>
            <h3 className="heading-font" style={{ marginTop: 0 }}>
              No products published in this view yet
            </h3>
            <p style={{ color: '#A0A0A0', fontSize: 14, marginBottom: 20 }}>
              Add your official CREDO garments, images, sizes, and pricing from the Admin Dashboard.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
              <Link to="/shop" className="btn-outline btn-sm">
                Reset Filters
              </Link>
              <Link to="/admin" className="btn-chrome btn-sm">
                Add Products in Admin
              </Link>
            </div>
          </div>
        )}
      </div>

      <QuickViewModal product={quickViewProduct} onClose={() => setQuickViewProduct(null)} />
    </div>
  );
}
