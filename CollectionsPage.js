import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { assetUrl } from '../services/api';

export default function CollectionsPage() {
  const { collections, categories } = useStore();

  return (
    <div className="section-pad">
      <div className="credo-container">
        <div style={{ marginBottom: 36 }}>
          <div style={{ fontSize: 11, color: '#969696', letterSpacing: '0.18em' }}>
            CREDO CAPSULES &amp; DROPS
          </div>
          <h1 className="display-title" style={{ margin: '6px 0 0', fontSize: 'clamp(28px, 4vw, 44px)' }}>
            Collections
          </h1>
        </div>

        {collections.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24 }}>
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
                <div style={{ padding: 24 }}>
                  <div style={{ fontSize: 11, color: '#C0C0C0' }}>
                    {col._count?.products || 0} PRODUCT(S)
                  </div>
                  <h2 className="heading-font" style={{ margin: '8px 0 6px', fontSize: 22 }}>
                    {col.name}
                  </h2>
                  {col.subtitle && <p style={{ color: '#A0A0A0', fontSize: 13 }}>{col.subtitle}</p>}
                  <span className="btn-outline btn-sm" style={{ marginTop: 12 }}>
                    View Capsule <ArrowRight size={13} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="credo-surface" style={{ padding: 40, textAlign: 'center', marginBottom: 40 }}>
            <h3 className="heading-font" style={{ marginTop: 0 }}>
              No capsules created yet
            </h3>
            <p style={{ color: '#A0A0A0', fontSize: 14 }}>
              Create capsule collections in Admin → Collections, or browse by highlight category below.
            </p>
            <Link to="/admin" className="btn-chrome btn-sm" style={{ marginTop: 10 }}>
              Manage Collections
            </Link>
          </div>
        )}

        <h2 className="display-title" style={{ fontSize: 22, marginTop: 48, marginBottom: 20 }}>
          Instagram Highlight Categories
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
          {categories.map((cat) => (
            <Link key={cat.id} to={`/category/${cat.slug}`} className="credo-card" style={{ padding: 18 }}>
              <span className="badge badge-chrome">{cat.highlight || cat.name}</span>
              <div className="heading-font" style={{ marginTop: 12, fontSize: 16 }}>
                {cat.name}
              </div>
              <div style={{ fontSize: 12, color: '#969696', marginTop: 4 }}>
                {cat._count?.products || 0} items
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
