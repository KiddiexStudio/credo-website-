import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Flame,
  Instagram,
  Sparkles,
  ShieldCheck,
  Printer,
  MailCheck,
  Star,
} from 'lucide-react';
import api, { assetUrl } from '../services/api';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import ProductCard from '../components/ProductCard';
import QuickViewModal from '../components/QuickViewModal';

export default function HomePage() {
  const { config, categories, collections } = useStore();
  const { showToast } = useToast();

  const [newArrivals, setNewArrivals] = useState([]);
  const [bestSellers, setBestSellers] = useState([]);
  const [trending, setTrending] = useState([]);
  const [socialPosts, setSocialPosts] = useState([]);
  const [banners, setBanners] = useState([]);
  const [testimonials, setTestimonials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [newRes, bestRes, trendRes, igRes, banRes, testRes] = await Promise.all([
          api.get('/catalog/products?newArrival=true&limit=4'),
          api.get('/catalog/products?bestSeller=true&limit=4'),
          api.get('/trending'),
          api.get('/catalog/instagram'),
          api.get('/catalog/banners?placement=HERO'),
          api.get('/catalog/testimonials'),
        ]);
        if (!active) return;
        setNewArrivals(newRes.data.products || []);
        setBestSellers(bestRes.data.products || []);
        setTrending((trendRes.data.products || []).slice(0, 4));
        setSocialPosts(igRes.data.posts || []);
        setBanners(banRes.data.banners || []);
        setTestimonials(testRes.data.testimonials || []);
      } catch (e) {
        // Handled cleanly
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleNewsletter = async (e) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    try {
      await api.post('/catalog/newsletter', { email: newsletterEmail });
      showToast('You are subscribed to CREDO alerts', 'success');
      setNewsletterEmail('');
    } catch (err) {
      showToast(err.response?.data?.error || 'Subscription failed', 'error');
    }
  };

  const heroBanner = banners[0];

  return (
    <div>
      {/* 9. CINEMATIC FASHION HERO */}
      <section
        style={{
          position: 'relative',
          minHeight: '82vh',
          display: 'flex',
          alignItems: 'center',
          background:
            'radial-gradient(circle at 50% 25%, rgba(192,192,192,0.14) 0%, rgba(12,12,12,0.96) 55%, #050505 100%)',
          borderBottom: '1px solid rgba(192,192,192,0.16)',
          overflow: 'hidden',
          padding: '64px 0',
        }}
      >
        {heroBanner?.imageUrl && (
          <img
            src={assetUrl(heroBanner.imageUrl)}
            alt={heroBanner.title}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: 0.28,
            }}
          />
        )}

        <div className="credo-container" style={{ position: 'relative', zIndex: 2 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
              alignItems: 'center',
              gap: 48,
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65 }}
            >
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 12px',
                  border: '1px solid rgba(192,192,192,0.3)',
                  fontSize: 11,
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  color: '#C0C0C0',
                  marginBottom: 22,
                }}
              >
                <Sparkles size={13} /> OFFICIAL STOREFRONT · {config.instagramHandle}
              </div>

              <h1
                className="display-title"
                style={{
                  fontSize: 'clamp(36px, 5.5vw, 66px)',
                  lineHeight: 1.06,
                  margin: '0 0 20px',
                  fontWeight: 800,
                }}
              >
                <span className="chrome-text">BLACK &amp; CHROME</span>
                <br />
                STREETWEAR
              </h1>

              <p
                style={{
                  color: '#A0A0A0',
                  fontSize: 16,
                  maxWidth: 540,
                  lineHeight: 1.7,
                  marginBottom: 32,
                }}
              >
                {heroBanner?.subtitle ||
                  'Oversized graphic tees, seam-sculpted long-sleeve & fitted tops, washed baggy denim, cargo trousers, oversized shorts, and streetwear outerwear.'}
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                <Link to="/shop" className="btn-chrome">
                  Explore Shop <ArrowRight size={15} />
                </Link>
                <Link to="/trending" className="btn-outline">
                  <Flame size={15} /> Trending Clothes
                </Link>
              </div>
            </motion.div>

            {/* Official CREDO Metallic Logo Showcase (Undistorted) */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.75, delay: 0.1 }}
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <div
                style={{
                  width: '100%',
                  maxWidth: 420,
                  aspectRatio: '1 / 1',
                  background: '#050505',
                  border: '1px solid rgba(192,192,192,0.22)',
                  boxShadow: '0 24px 80px rgba(0,0,0,0.85), inset 0 0 60px rgba(192,192,192,0.06)',
                  padding: 20,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <img
                  src="/assets/credo-logo.jpg"
                  alt="CREDO Metallic Silver Gothic Logo"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 13. SHOP BY CATEGORY — INSTAGRAM HIGHLIGHTS */}
      <section className="section-pad" style={{ background: '#0C0C0C', borderBottom: '1px solid rgba(192,192,192,0.12)' }}>
        <div className="credo-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 32, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 11, color: '#969696', letterSpacing: '0.18em', textTransform: 'uppercase' }}>
                INSTAGRAM HIGHLIGHTS
              </div>
              <h2 className="display-title" style={{ margin: '6px 0 0', fontSize: 28 }}>
                Shop by Category
              </h2>
            </div>
            <Link to="/shop" className="btn-outline btn-sm">
              View All Categories <ArrowRight size={13} />
            </Link>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 16,
            }}
          >
            {categories.map((cat, idx) => (
              <motion.div
                key={cat.id}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: idx * 0.05 }}
              >
                <Link
                  to={`/category/${cat.slug}`}
                  className="credo-card"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    padding: 20,
                    minHeight: 150,
                    transition: 'border-color 0.2s ease, transform 0.2s ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge badge-chrome">{cat.highlight || cat.name}</span>
                    <span className="mono-font" style={{ fontSize: 11, color: '#969696' }}>
                      {cat._count?.products || 0} items
                    </span>
                  </div>
                  <div style={{ marginTop: 18 }}>
                    <div className="heading-font" style={{ fontSize: 17, fontWeight: 700 }}>
                      {cat.name}
                    </div>
                    <div style={{ fontSize: 12, color: '#A0A0A0', marginTop: 4 }}>
                      {cat.description}
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 12. DEDICATED TRENDING NOW SECTION */}
      <section className="section-pad">
        <div className="credo-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 32, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 11, color: '#C0C0C0', letterSpacing: '0.18em', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Flame size={14} /> CURATED &amp; ACTIVITY-RANKED
              </div>
              <h2 className="display-title" style={{ margin: '6px 0 0', fontSize: 28 }}>
                Trending Now
              </h2>
            </div>
            <Link to="/trending" className="btn-chrome btn-sm">
              Open Trending Page <ArrowRight size={13} />
            </Link>
          </div>

          {loading ? (
            <div className="products-grid">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="skeleton" style={{ height: 380 }} />
              ))}
            </div>
          ) : trending.length > 0 ? (
            <div className="products-grid">
              {trending.map((p, i) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  onQuickView={setQuickViewProduct}
                  rankBadge={p.isTrendingPinned ? `#${i + 1} PINNED` : `#${i + 1} TRENDING`}
                />
              ))}
            </div>
          ) : (
            <EmptyCatalogNotice title="No trending garments published yet" />
          )}
        </div>
      </section>

      {/* 10. NEW ARRIVALS */}
      <section className="section-pad" style={{ background: '#0C0C0C', borderTop: '1px solid rgba(192,192,192,0.12)' }}>
        <div className="credo-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 32, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 11, color: '#969696', letterSpacing: '0.18em', textTransform: 'uppercase' }}>
                LATEST DROPS
              </div>
              <h2 className="display-title" style={{ margin: '6px 0 0', fontSize: 28 }}>
                New Arrivals
              </h2>
            </div>
            <Link to="/shop?newArrival=true" className="btn-outline btn-sm">
              Shop New Arrivals <ArrowRight size={13} />
            </Link>
          </div>

          {newArrivals.length > 0 ? (
            <div className="products-grid">
              {newArrivals.map((p) => (
                <ProductCard key={p.id} product={p} onQuickView={setQuickViewProduct} />
              ))}
            </div>
          ) : (
            <EmptyCatalogNotice title="New arrivals will appear here once published in Admin" />
          )}
        </div>
      </section>

      {/* 11. BEST SELLERS */}
      <section className="section-pad">
        <div className="credo-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 32, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 11, color: '#969696', letterSpacing: '0.18em', textTransform: 'uppercase' }}>
                SIGNATURE PIECES
              </div>
              <h2 className="display-title" style={{ margin: '6px 0 0', fontSize: 28 }}>
                Best Sellers
              </h2>
            </div>
            <Link to="/shop?bestSeller=true" className="btn-outline btn-sm">
              Shop Best Sellers <ArrowRight size={13} />
            </Link>
          </div>

          {bestSellers.length > 0 ? (
            <div className="products-grid">
              {bestSellers.map((p) => (
                <ProductCard key={p.id} product={p} onQuickView={setQuickViewProduct} />
              ))}
            </div>
          ) : (
            <EmptyCatalogNotice title="Best sellers will appear here once added in Admin" />
          )}
        </div>
      </section>

      {/* 14. FEATURED COLLECTIONS */}
      {collections.length > 0 && (
        <section className="section-pad" style={{ background: '#0C0C0C', borderTop: '1px solid rgba(192,192,192,0.12)' }}>
          <div className="credo-container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 32 }}>
              <div>
                <div style={{ fontSize: 11, color: '#969696', letterSpacing: '0.18em', textTransform: 'uppercase' }}>
                  CAPSULES
                </div>
                <h2 className="display-title" style={{ margin: '6px 0 0', fontSize: 28 }}>
                  Featured Collections
                </h2>
              </div>
              <Link to="/collections" className="btn-outline btn-sm">
                All Collections <ArrowRight size={13} />
              </Link>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
              {collections.map((col) => (
                <Link
                  key={col.id}
                  to={`/collections/${col.slug}`}
                  className="credo-card"
                  style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
                >
                  {col.bannerUrl && (
                    <div style={{ aspectRatio: '16 / 9', background: '#050505' }}>
                      <img
                        src={assetUrl(col.bannerUrl)}
                        alt={col.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </div>
                  )}
                  <div style={{ padding: 20 }}>
                    <h3 className="heading-font" style={{ margin: 0, fontSize: 18 }}>
                      {col.name}
                    </h3>
                    {col.subtitle && (
                      <p style={{ color: '#A0A0A0', fontSize: 13, margin: '6px 0 0' }}>{col.subtitle}</p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 15 & 16. INSTAGRAM LOOKBOOK & SHOP THE LOOK */}
      <section className="section-pad" style={{ background: '#0C0C0C', borderTop: '1px solid rgba(192,192,192,0.12)' }}>
        <div className="credo-container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 32, flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 11, color: '#C0C0C0', letterSpacing: '0.18em', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Instagram size={14} /> {config.instagramHandle}
              </div>
              <h2 className="display-title" style={{ margin: '6px 0 0', fontSize: 28 }}>
                Instagram Lookbook &amp; Shop the Look
              </h2>
            </div>
            <a href={config.instagramUrl} target="_blank" rel="noreferrer" className="btn-outline btn-sm">
              Follow {config.instagramHandle} <ArrowRight size={13} />
            </a>
          </div>

          {socialPosts.length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16 }}>
              {socialPosts.map((post) => (
                <div key={post.id} className="credo-card" style={{ overflow: 'hidden' }}>
                  <div style={{ aspectRatio: '4 / 5', background: '#050505', position: 'relative' }}>
                    <img
                      src={assetUrl(post.mediaUrl)}
                      alt={post.title || 'CREDO Lookbook'}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    {post.isReel && (
                      <span className="badge badge-chrome" style={{ position: 'absolute', top: 10, left: 10 }}>
                        REEL
                      </span>
                    )}
                  </div>
                  <div style={{ padding: 14 }}>
                    {post.caption && (
                      <p style={{ fontSize: 12, color: '#A0A0A0', margin: '0 0 10px' }}>{post.caption}</p>
                    )}
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {Array.isArray(post.taggedSkus) &&
                        post.taggedSkus.map((skuOrSlug, i) => (
                          <Link key={i} to={`/shop?q=${encodeURIComponent(skuOrSlug)}`} className="btn-outline btn-sm">
                            Shop {skuOrSlug}
                          </Link>
                        ))}
                      {post.permalink && (
                        <a href={post.permalink} target="_blank" rel="noreferrer" className="btn-chrome btn-sm">
                          View Post
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="credo-card" style={{ padding: 20 }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                  gap: 24,
                  alignItems: 'center',
                }}
              >
                <img
                  src="/assets/credo-instagram-ref.jpg"
                  alt="CREDO Official Instagram Grid"
                  style={{ width: '100%', borderRadius: 4, border: '1px solid rgba(192,192,192,0.2)' }}
                />
                <div>
                  <span className="badge badge-chrome" style={{ marginBottom: 12 }}>
                    OFFICIAL REFERENCE FEED
                  </span>
                  <h3 className="heading-font" style={{ margin: '8px 0 10px', fontSize: 22 }}>
                    @credo__clothing_ Lookbook
                  </h3>
                  <p style={{ color: '#A0A0A0', fontSize: 14, lineHeight: 1.7 }}>
                    Manage and tag individual Instagram posts, reels, and Shop-This-Look outfits directly
                    from <strong style={{ color: '#fff' }}>Admin → Instagram Management</strong>, or link
                    Meta Graph API credentials in your environment.
                  </p>
                  <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
                    <a href={config.instagramUrl} target="_blank" rel="noreferrer" className="btn-chrome btn-sm">
                      Open Instagram
                    </a>
                    <Link to="/admin" className="btn-outline btn-sm">
                      Manage Lookbook in Admin
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 17. BRAND AESTHETIC & AUTOMATED FULFILLMENT */}
      <section className="section-pad">
        <div className="credo-container">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
            <div className="credo-surface" style={{ padding: 24 }}>
              <ShieldCheck size={24} color="#C0C0C0" />
              <h3 className="heading-font" style={{ marginTop: 14, fontSize: 16 }}>
                Verified Checkout &amp; Invoicing
              </h3>
              <p style={{ color: '#A0A0A0', fontSize: 13, lineHeight: 1.65 }}>
                Every eligible order automatically receives a unique sequential invoice PDF with configurable
                Indian GST breakdown.
              </p>
            </div>
            <div className="credo-surface" style={{ padding: 24 }}>
              <MailCheck size={24} color="#C0C0C0" />
              <h3 className="heading-font" style={{ marginTop: 14, fontSize: 16 }}>
                Instant Digital Copy
              </h3>
              <p style={{ color: '#A0A0A0', fontSize: 13, lineHeight: 1.65 }}>
                Download your invoice PDF anytime from My Orders &amp; Invoices and receive automatic email
                delivery where configured.
              </p>
            </div>
            <div className="credo-surface" style={{ padding: 24 }}>
              <Printer size={24} color="#C0C0C0" />
              <h3 className="heading-font" style={{ marginTop: 14, fontSize: 16 }}>
                Printed Inside Every Parcel
              </h3>
              <p style={{ color: '#A0A0A0', fontSize: 13, lineHeight: 1.65 }}>
                Our fulfillment queue tracks physical printing and confirms insertion of the paper invoice
                inside your CREDO parcel prior to dispatch.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 18. CUSTOMER TESTIMONIALS */}
      {testimonials.length > 0 && (
        <section className="section-pad" style={{ background: '#0C0C0C', borderTop: '1px solid rgba(192,192,192,0.12)' }}>
          <div className="credo-container">
            <h2 className="display-title" style={{ fontSize: 26, marginBottom: 24 }}>
              Client Reviews
            </h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 18 }}>
              {testimonials.map((t) => (
                <div key={t.id} className="credo-card" style={{ padding: 22 }}>
                  <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
                    {Array.from({ length: t.rating }).map((_, idx) => (
                      <Star key={idx} size={14} fill="#C0C0C0" color="#C0C0C0" />
                    ))}
                  </div>
                  <p style={{ fontSize: 14, color: '#F5F5F5', lineHeight: 1.6 }}>“{t.quote}”</p>
                  <div style={{ fontSize: 12, color: '#969696', marginTop: 12 }}>
                    {t.author} {t.location ? `· ${t.location}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 19. NEWSLETTER */}
      <section className="section-pad" style={{ borderTop: '1px solid rgba(192,192,192,0.12)' }}>
        <div className="credo-container" style={{ maxWidth: 680, textAlign: 'center' }}>
          <h2 className="display-title" style={{ fontSize: 28, marginBottom: 10 }}>
            Stay Connected to CREDO
          </h2>
          <p style={{ color: '#A0A0A0', fontSize: 14, marginBottom: 24 }}>
            Official release notifications, capsule launches, and restock alerts.
          </p>
          <form onSubmit={handleNewsletter} style={{ display: 'flex', gap: 10, maxWidth: 480, margin: '0 auto' }}>
            <input
              type="email"
              className="credo-input"
              placeholder="Enter your email"
              value={newsletterEmail}
              onChange={(e) => setNewsletterEmail(e.target.value)}
              required
            />
            <button type="submit" className="btn-chrome">
              Subscribe
            </button>
          </form>
        </div>
      </section>

      <QuickViewModal product={quickViewProduct} onClose={() => setQuickViewProduct(null)} />
    </div>
  );
}

function EmptyCatalogNotice({ title }) {
  return (
    <div
      className="credo-surface"
      style={{
        padding: 36,
        textAlign: 'center',
        borderStyle: 'dashed',
      }}
    >
      <p style={{ color: '#A0A0A0', margin: '0 0 16px', fontSize: 14 }}>{title}</p>
      <Link to="/admin" className="btn-outline btn-sm">
        Open Admin Catalog Manager
      </Link>
    </div>
  );
}
