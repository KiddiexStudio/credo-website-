import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Instagram, ArrowUpRight } from 'lucide-react';
import api from '../services/api';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';

export default function Footer() {
  const { config } = useStore();
  const { showToast } = useToast();
  const [email, setEmail] = useState('');

  const handleSubscribe = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    try {
      await api.post('/catalog/newsletter', { email });
      showToast('Subscribed to CREDO updates', 'success');
      setEmail('');
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not subscribe', 'error');
    }
  };

  return (
    <footer
      className="no-print"
      style={{
        background: '#050505',
        borderTop: '1px solid rgba(192,192,192,0.18)',
        padding: '64px 0 32px',
        marginTop: 64,
      }}
    >
      <div className="credo-container">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 40,
            marginBottom: 48,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <img
                src="/assets/credo-logo.jpg"
                alt="CREDO Logo"
                style={{ width: 52, height: 52, objectFit: 'contain' }}
              />
              <span className="display-title chrome-text" style={{ fontSize: 22, fontWeight: 800 }}>
                CREDO
              </span>
            </div>
            <p style={{ color: '#A0A0A0', fontSize: 13, lineHeight: 1.7 }}>
              Official online storefront for CREDO streetwear. Black-and-chrome silhouettes, washed
              denim, graphic tees, and automated digital + parcel-printed invoicing on every
              eligible order.
            </p>
            <a
              href={config.instagramUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-outline btn-sm"
              style={{ marginTop: 14 }}
            >
              <Instagram size={14} />
              {config.instagramHandle}
              <ArrowUpRight size={13} />
            </a>
          </div>

          <div>
            <h4 className="heading-font" style={{ fontSize: 12, letterSpacing: '0.14em', marginBottom: 16 }}>
              NAVIGATION
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, color: '#A0A0A0' }}>
              <Link to="/shop">All Clothing</Link>
              <Link to="/trending">Trending Now</Link>
              <Link to="/collections">Collections</Link>
              <Link to="/shop?newArrival=true">New Arrivals</Link>
              <Link to="/shop?bestSeller=true">Best Sellers</Link>
            </div>
          </div>

          <div>
            <h4 className="heading-font" style={{ fontSize: 12, letterSpacing: '0.14em', marginBottom: 16 }}>
              CLIENT SERVICES
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, color: '#A0A0A0' }}>
              <Link to="/account">My Account &amp; Orders</Link>
              <Link to="/account?tab=invoices">My Invoices &amp; Credit Notes</Link>
              <Link to="/cart">Shopping Bag</Link>
              <Link to="/admin">Admin &amp; Fulfillment Portal</Link>
            </div>
          </div>

          <div>
            <h4 className="heading-font" style={{ fontSize: 12, letterSpacing: '0.14em', marginBottom: 16 }}>
              NEWSLETTER
            </h4>
            <p style={{ fontSize: 13, color: '#A0A0A0', marginBottom: 12 }}>
              Receive drop alerts and restock notices directly from CREDO.
            </p>
            <form onSubmit={handleSubscribe} style={{ display: 'flex', gap: 8 }}>
              <input
                type="email"
                className="credo-input"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <button type="submit" className="btn-chrome btn-sm">
                Join
              </button>
            </form>
            {(config.email || config.phone) && (
              <div style={{ marginTop: 14, fontSize: 12, color: '#969696' }}>
                {config.email && <div>Support: {config.email}</div>}
                {config.phone && <div>Tel: {config.phone}</div>}
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            borderTop: '1px solid rgba(192,192,192,0.12)',
            paddingTop: 20,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 12,
            fontSize: 12,
            color: '#969696',
          }}
        >
          <span>© {new Date().getFullYear()} CREDO. All rights reserved.</span>
          <span>{config.returnPolicyText}</span>
        </div>
      </div>
    </footer>
  );
}
