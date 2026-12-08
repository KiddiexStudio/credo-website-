import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  User,
  Heart,
  ShoppingBag,
  Menu,
  X,
  ShieldCheck,
  Flame,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';

export default function Navbar() {
  const { user, isAdmin } = useAuth();
  const { config, cartCount, wishlist, setCartDrawerOpen } = useStore();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const navLinks = [
    { label: 'Home', to: '/' },
    { label: 'Shop', to: '/shop' },
    { label: 'Collections', to: '/collections' },
    { label: 'Trending', to: '/trending', icon: true },
    { label: 'New Arrivals', to: '/shop?newArrival=true' },
    { label: 'Best Sellers', to: '/shop?bestSeller=true' },
  ];

  const handleSearch = (e) => {
    e.preventDefault();
    setSearchOpen(false);
    navigate(`/shop?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className="no-print" style={{ position: 'sticky', top: 0, zIndex: 1000 }}>
      {/* Animated Announcement Bar */}
      <div
        style={{
          background: '#0C0C0C',
          borderBottom: '1px solid rgba(192,192,192,0.18)',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          padding: '7px 0',
          fontSize: 11,
          fontFamily: 'var(--font-heading)',
          letterSpacing: '0.16em',
          textTransform: 'uppercase',
          color: '#C0C0C0',
        }}
      >
        <motion.div
          animate={{ x: ['0%', '-50%'] }}
          transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
          style={{ display: 'inline-flex', gap: 56 }}
        >
          <span>{config.announcementText}</span>
          <span>INSTAGRAM {config.instagramHandle}</span>
          <span>{config.announcementText}</span>
          <span>INSTAGRAM {config.instagramHandle}</span>
        </motion.div>
      </div>

      {/* Main Sticky Header */}
      <header
        style={{
          background: 'rgba(5, 5, 5, 0.9)',
          backdropFilter: 'blur(14px)',
          borderBottom: '1px solid rgba(192, 192, 192, 0.16)',
          height: 72,
        }}
      >
        <div
          className="credo-container"
          style={{
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          {/* Left: Mobile Trigger + Official CREDO Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              aria-label="Menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="mobile-only-btn"
              style={{
                background: 'none',
                border: 'none',
                color: '#fff',
                cursor: 'pointer',
                display: 'none',
                padding: 4,
              }}
            >
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>

            <Link
              to="/"
              style={{ display: 'flex', alignItems: 'center', gap: 10 }}
              aria-label="CREDO Home"
            >
              <img
                src="/assets/credo-logo.jpg"
                alt="CREDO Official Logo"
                style={{
                  height: 46,
                  width: 46,
                  objectFit: 'contain',
                  borderRadius: 2,
                }}
              />
              <span
                className="display-title chrome-text"
                style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.2em' }}
              >
                CREDO
              </span>
            </Link>
          </div>

          {/* Center: Desktop Nav Links */}
          <nav className="desktop-nav" style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            {navLinks.map((item) => {
              const active =
                item.to === '/'
                  ? location.pathname === '/'
                  : location.pathname + location.search === item.to ||
                    (item.to === '/trending' && location.pathname === '/trending');
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: 12,
                    fontWeight: active ? 700 : 500,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    color: active ? '#FFFFFF' : '#A0A0A0',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    borderBottom: active ? '1px solid #C0C0C0' : '1px solid transparent',
                    paddingBottom: 3,
                    transition: 'color 0.2s ease',
                  }}
                >
                  {item.icon && <Flame size={13} color="#C0C0C0" />}
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <button
              aria-label="Search"
              onClick={() => setSearchOpen((v) => !v)}
              style={{
                background: 'none',
                border: 'none',
                color: '#F5F5F5',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <Search size={19} />
            </button>

            {isAdmin && (
              <Link
                to="/admin"
                title="Admin Dashboard"
                className="btn-outline btn-sm"
                style={{ padding: '5px 10px', fontSize: 10 }}
              >
                <ShieldCheck size={13} />
                Admin
              </Link>
            )}

            <Link
              to="/account"
              aria-label="Customer Account"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                color: '#F5F5F5',
                fontSize: 12,
              }}
            >
              <User size={19} />
              <span className="hide-sm" style={{ fontSize: 11, color: '#A0A0A0' }}>
                {user ? user.fullName.split(' ')[0] : 'Account'}
              </span>
            </Link>

            <Link
              to="/account?tab=wishlist"
              aria-label="Wishlist"
              style={{ position: 'relative', color: '#F5F5F5', display: 'flex' }}
            >
              <Heart size={19} />
              {(wishlist?.items?.length || 0) > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -7,
                    background: '#C0C0C0',
                    color: '#050505',
                    fontSize: 9,
                    fontWeight: 800,
                    borderRadius: '50%',
                    width: 15,
                    height: 15,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {wishlist.items.length}
                </span>
              )}
            </Link>

            <button
              aria-label="Shopping Bag"
              onClick={() => setCartDrawerOpen(true)}
              style={{
                position: 'relative',
                background: 'none',
                border: 'none',
                color: '#F5F5F5',
                cursor: 'pointer',
                display: 'flex',
                padding: 2,
              }}
            >
              <ShoppingBag size={19} />
              {cartCount > 0 && (
                <span
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -7,
                    background: '#FFFFFF',
                    color: '#050505',
                    fontSize: 9,
                    fontWeight: 800,
                    borderRadius: '50%',
                    width: 16,
                    height: 16,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Search Dropdown Bar */}
        <AnimatePresence>
          {searchOpen && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              style={{
                background: '#0C0C0C',
                borderBottom: '1px solid rgba(192,192,192,0.2)',
                padding: '14px 0',
              }}
            >
              <form
                onSubmit={handleSearch}
                className="credo-container"
                style={{ display: 'flex', gap: 10 }}
              >
                <input
                  className="credo-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search oversized tees, washed denim, cargo trousers, jackets, SKU..."
                  autoFocus
                />
                <button type="submit" className="btn-chrome">
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="btn-outline"
                >
                  Close
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              style={{
                background: '#0C0C0C',
                borderBottom: '1px solid rgba(192,192,192,0.2)',
                padding: '16px 24px 24px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {navLinks.map((item) => (
                  <Link
                    key={item.label}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    style={{
                      fontFamily: 'var(--font-heading)',
                      fontSize: 14,
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: '#F5F5F5',
                    }}
                  >
                    {item.label}
                  </Link>
                ))}
                <Link
                  to="/cart"
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ fontFamily: 'var(--font-heading)', fontSize: 14, color: '#C0C0C0' }}
                >
                  Shopping Bag ({cartCount})
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <style>{`
        @media (max-width: 1024px) {
          .desktop-nav { display: none !important; }
          .mobile-only-btn { display: inline-flex !important; }
        }
        @media (max-width: 640px) {
          .hide-sm { display: none !important; }
        }
      `}</style>
    </div>
  );
}
