import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Heart, ShoppingBag, Zap, Ruler, Star, ZoomIn } from 'lucide-react';
import api, { assetUrl, formatINR } from '../services/api';
import { useStore } from '../context/StoreContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ProductCard from '../components/ProductCard';

export default function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { addToCart, toggleWishlist, isWishlisted, trackRecentlyViewed, recentlyViewed, config } = useStore();

  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeImage, setActiveImage] = useState(0);
  const [zoomActive, setZoomActive] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [qty, setQty] = useState(1);
  const [showSizeGuide, setShowSizeGuide] = useState(false);

  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', comment: '' });

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/catalog/products/${slug}`)
      .then((res) => {
        if (!active) return;
        const p = res.data.product;
        setProduct(p);
        setRelated(res.data.related || []);
        setActiveImage(0);
        const s = Array.from(new Set((p.variants || []).map((v) => v.size)));
        const c = Array.from(new Set((p.variants || []).map((v) => v.color)));
        setSelectedSize(s[0] || '');
        setSelectedColor(c[0] || '');
        trackRecentlyViewed(p);
      })
      .catch(() => {
        if (active) setProduct(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, trackRecentlyViewed]);

  if (loading) {
    return (
      <div className="section-pad">
        <div className="credo-container">
          <div className="skeleton" style={{ height: 520 }} />
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="section-pad">
        <div className="credo-container" style={{ textAlign: 'center' }}>
          <h2 className="display-title">Product Not Found</h2>
          <button onClick={() => navigate('/shop')} className="btn-chrome">
            Return to Shop
          </button>
        </div>
      </div>
    );
  }

  const variants = product.variants || [];
  const sizes = Array.from(new Set(variants.map((v) => v.size)));
  const colors = Array.from(new Set(variants.map((v) => v.color)));
  const matchedVariant =
    variants.find((v) => v.size === selectedSize && v.color === selectedColor) ||
    variants.find((v) => v.size === selectedSize) ||
    variants[0];

  const stock = matchedVariant?.inventory?.quantityAvailable || 0;
  const rawPrice = Number(matchedVariant?.price ?? product.basePrice ?? 0);
  const pct = Number(product.discountPercent || 0);
  const finalPrice = pct > 0 ? rawPrice * (1 - pct / 100) : rawPrice;
  const images = product.images || [];
  const wished = isWishlisted(product.id);

  const avgRating =
    product.reviews?.length > 0
      ? (product.reviews.reduce((a, r) => a + r.rating, 0) / product.reviews.length).toFixed(1)
      : null;

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      showToast('Sign in to post a review', 'info');
      return;
    }
    try {
      const res = await api.post(`/shop/products/${product.id}/reviews`, reviewForm);
      setProduct((prev) => ({ ...prev, reviews: [res.data.review, ...(prev.reviews || [])] }));
      setReviewForm({ rating: 5, title: '', comment: '' });
      showToast('Review published', 'success');
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not submit review', 'error');
    }
  };

  return (
    <div className="section-pad">
      <div className="credo-container">
        {/* Main 2-column PDP */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 40,
            alignItems: 'start',
          }}
        >
          {/* Image Gallery with Interactive Zoom (original colours preserved) */}
          <div>
            <div
              onMouseEnter={() => setZoomActive(true)}
              onMouseLeave={() => setZoomActive(false)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 100;
                const y = ((e.clientY - rect.top) / rect.height) * 100;
                setZoomPos({ x, y });
              }}
              style={{
                position: 'relative',
                aspectRatio: '3 / 4',
                background: '#0C0C0C',
                border: '1px solid rgba(192,192,192,0.18)',
                overflow: 'hidden',
                cursor: 'zoom-in',
              }}
            >
              {images[activeImage] ? (
                <img
                  src={assetUrl(images[activeImage].url)}
                  alt={product.name}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`,
                    transform: zoomActive ? 'scale(1.65)' : 'scale(1)',
                    transition: 'transform 0.15s ease-out',
                  }}
                />
              ) : (
                <div style={{ padding: 40, textAlign: 'center', color: '#969696' }}>No Image</div>
              )}
              <div
                style={{
                  position: 'absolute',
                  bottom: 12,
                  right: 12,
                  background: 'rgba(5,5,5,0.75)',
                  padding: '5px 8px',
                  fontSize: 11,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  color: '#C0C0C0',
                }}
              >
                <ZoomIn size={13} /> Hover to zoom
              </div>
            </div>

            {images.length > 1 && (
              <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                {images.map((img, i) => (
                  <button
                    key={img.id}
                    onClick={() => setActiveImage(i)}
                    style={{
                      width: 72,
                      height: 90,
                      padding: 0,
                      border: i === activeImage ? '2px solid #C0C0C0' : '1px solid rgba(192,192,192,0.2)',
                      background: '#050505',
                      cursor: 'pointer',
                    }}
                  >
                    <img
                      src={assetUrl(img.url)}
                      alt=""
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Details */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <div style={{ fontSize: 11, color: '#969696', letterSpacing: '0.16em', textTransform: 'uppercase' }}>
                {product.category?.name} · HSN {product.hsnCode}
              </div>
              <h1 className="display-title" style={{ margin: '8px 0', fontSize: 'clamp(24px, 3.2vw, 34px)' }}>
                {product.name}
              </h1>
              {avgRating && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#C0C0C0' }}>
                  <Star size={14} fill="#C0C0C0" /> {avgRating} ({product.reviews.length} review
                  {product.reviews.length === 1 ? '' : 's'})
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
              <span className="mono-font" style={{ fontSize: 26, fontWeight: 700 }}>
                {formatINR(finalPrice, config.currency)}
              </span>
              {pct > 0 && (
                <>
                  <span className="mono-font" style={{ color: '#969696', textDecoration: 'line-through' }}>
                    {formatINR(rawPrice, config.currency)}
                  </span>
                  <span className="badge badge-danger">-{pct.toFixed(0)}% OFF</span>
                </>
              )}
            </div>

            <p style={{ color: '#A0A0A0', fontSize: 14, lineHeight: 1.7, margin: 0 }}>
              {product.description}
            </p>

            {/* Size Selector */}
            {sizes.length > 0 && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="credo-label" style={{ margin: 0 }}>
                    Select Size
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSizeGuide((v) => !v)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#C0C0C0',
                      cursor: 'pointer',
                      fontSize: 12,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <Ruler size={13} /> Size Guide
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {sizes.map((s) => (
                    <button
                      key={s}
                      onClick={() => setSelectedSize(s)}
                      className={selectedSize === s ? 'btn-chrome btn-sm' : 'btn-outline btn-sm'}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Color Selector */}
            {colors.length > 0 && (
              <div>
                <span className="credo-label">Select Colour</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {colors.map((c) => (
                    <button
                      key={c}
                      onClick={() => setSelectedColor(c)}
                      className={selectedColor === c ? 'btn-chrome btn-sm' : 'btn-outline btn-sm'}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Stock & Quantity */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <span className="credo-label">Quantity</span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, stock)}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                  className="credo-input"
                  style={{ width: 84 }}
                />
              </div>
              <div style={{ fontSize: 13 }}>
                {matchedVariant ? (
                  <div style={{ color: stock > 0 ? '#4ADE80' : '#F87171' }}>
                    {stock > 0 ? `In Stock (${stock} left)` : 'Out of stock'} · SKU:{' '}
                    <span className="mono-font">{matchedVariant.sku}</span>
                  </div>
                ) : (
                  <div style={{ color: '#F87171' }}>No variants configured</div>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button
                disabled={!matchedVariant || stock < qty}
                onClick={() => addToCart(matchedVariant.id, qty, true)}
                className="btn-outline"
                style={{ flex: 1, minWidth: 160 }}
              >
                <ShoppingBag size={16} /> Add to Bag
              </button>
              <button
                disabled={!matchedVariant || stock < qty}
                onClick={async () => {
                  await addToCart(matchedVariant.id, qty, false);
                  navigate('/checkout');
                }}
                className="btn-chrome"
                style={{ flex: 1, minWidth: 160 }}
              >
                <Zap size={16} /> Buy Now
              </button>
              <button
                onClick={() => toggleWishlist(product.id)}
                className="btn-outline"
                aria-label="Wishlist"
              >
                <Heart size={16} fill={wished ? '#F87171' : 'none'} color={wished ? '#F87171' : '#fff'} />
              </button>
            </div>

            {/* Fabric & Care */}
            {(product.fabricDetails || product.careInstructions) && (
              <div className="credo-surface" style={{ padding: 16, fontSize: 13, color: '#A0A0A0' }}>
                {product.fabricDetails && (
                  <div style={{ marginBottom: 8 }}>
                    <strong style={{ color: '#F5F5F5' }}>Fabric &amp; Construction: </strong>
                    {product.fabricDetails}
                  </div>
                )}
                {product.careInstructions && (
                  <div>
                    <strong style={{ color: '#F5F5F5' }}>Care: </strong>
                    {product.careInstructions}
                  </div>
                )}
              </div>
            )}

            {/* Size Guide Box */}
            {showSizeGuide && (
              <div className="credo-card" style={{ padding: 16 }}>
                <h4 className="heading-font" style={{ margin: '0 0 10px', fontSize: 13 }}>
                  Garment Size Guide
                </h4>
                {product.sizeGuideJson ? (
                  <pre style={{ margin: 0, fontSize: 12, color: '#C0C0C0', whiteSpace: 'pre-wrap' }}>
                    {typeof product.sizeGuideJson === 'string'
                      ? product.sizeGuideJson
                      : JSON.stringify(product.sizeGuideJson, null, 2)}
                  </pre>
                ) : (
                  <p style={{ fontSize: 12, color: '#A0A0A0', margin: 0 }}>
                    Streetwear oversized silhouettes are cut relaxed. Size guides can be customized per
                    garment in Admin → Products.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Customer Reviews */}
        <section style={{ marginTop: 64, borderTop: '1px solid rgba(192,192,192,0.14)', paddingTop: 40 }}>
          <h2 className="display-title" style={{ fontSize: 22, marginBottom: 20 }}>
            Customer Reviews ({product.reviews?.length || 0})
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 28 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {(product.reviews || []).length === 0 ? (
                <p style={{ color: '#A0A0A0', fontSize: 14 }}>No reviews yet for this piece.</p>
              ) : (
                product.reviews.map((rev) => (
                  <div key={rev.id} className="credo-surface" style={{ padding: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{rev.user?.fullName || 'Client'}</strong>
                      {rev.isVerified && <span className="badge badge-success">Verified Purchase</span>}
                    </div>
                    <div style={{ display: 'flex', gap: 3, margin: '6px 0' }}>
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} size={13} fill="#C0C0C0" color="#C0C0C0" />
                      ))}
                    </div>
                    {rev.title && <div style={{ fontWeight: 600, fontSize: 13 }}>{rev.title}</div>}
                    <p style={{ color: '#A0A0A0', fontSize: 13, margin: '6px 0 0' }}>{rev.comment}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSubmitReview} className="credo-card" style={{ padding: 20 }}>
              <h4 className="heading-font" style={{ margin: '0 0 14px' }}>
                Write a Review
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label className="credo-label">Rating</label>
                  <select
                    className="credo-select"
                    value={reviewForm.rating}
                    onChange={(e) => setReviewForm((f) => ({ ...f, rating: Number(e.target.value) }))}
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>
                        {r} Stars
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="credo-label">Title</label>
                  <input
                    className="credo-input"
                    value={reviewForm.title}
                    onChange={(e) => setReviewForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Fit & quality"
                  />
                </div>
                <div>
                  <label className="credo-label">Comment</label>
                  <textarea
                    className="credo-textarea"
                    rows={3}
                    required
                    value={reviewForm.comment}
                    onChange={(e) => setReviewForm((f) => ({ ...f, comment: e.target.value }))}
                    placeholder="Share sizing and fabric feedback..."
                  />
                </div>
                <button type="submit" className="btn-chrome btn-sm">
                  Submit Review
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Related Products */}
        {related.length > 0 && (
          <section style={{ marginTop: 64 }}>
            <h2 className="display-title" style={{ fontSize: 22, marginBottom: 20 }}>
              Related Pieces
            </h2>
            <div className="products-grid">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}

        {/* Recently Viewed */}
        {recentlyViewed.filter((p) => p.id !== product.id).length > 0 && (
          <section style={{ marginTop: 56 }}>
            <h2 className="display-title" style={{ fontSize: 22, marginBottom: 20 }}>
              Recently Viewed
            </h2>
            <div className="products-grid">
              {recentlyViewed
                .filter((p) => p.id !== product.id)
                .slice(0, 4)
                .map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
