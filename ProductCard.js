import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Heart, Eye, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { assetUrl, formatINR } from '../services/api';

export default function ProductCard({ product, onQuickView, rankBadge }) {
  const { toggleWishlist, isWishlisted, addToCart, config } = useStore();
  const wished = isWishlisted(product.id);

  const primaryImg = product.images?.[0]?.url;
  const secondaryImg = product.images?.[1]?.url;
  const base = Number(product.basePrice || 0);
  const pct = Number(product.discountPercent || 0);
  const finalPrice = pct > 0 ? base * (1 - pct / 100) : base;

  const sizes = Array.from(new Set((product.variants || []).map((v) => v.size)));
  const colors = Array.from(new Set((product.variants || []).map((v) => v.color)));
  const firstInStock = (product.variants || []).find(
    (v) => (v.inventory?.quantityAvailable || 0) > 0
  );

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35 }}
      className="credo-card"
      style={{
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
      }}
    >
      {/* Product Photo — preserved in original colours */}
      <div
        style={{
          position: 'relative',
          aspectRatio: '3 / 4',
          background: '#0C0C0C',
          overflow: 'hidden',
        }}
      >
        <Link to={`/product/${product.slug}`} style={{ display: 'block', width: '100%', height: '100%' }}>
          {primaryImg ? (
            <img
              src={assetUrl(primaryImg)}
              alt={product.name}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transition: 'transform 0.45s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'scale(1.05)';
                if (secondaryImg) e.currentTarget.src = assetUrl(secondaryImg);
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'scale(1)';
                if (primaryImg) e.currentTarget.src = assetUrl(primaryImg);
              }}
            />
          ) : (
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#969696',
                fontSize: 12,
              }}
            >
              NO IMAGE
            </div>
          )}
        </Link>

        {/* Badges */}
        <div
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 5,
            pointerEvents: 'none',
          }}
        >
          {rankBadge && <span className="badge badge-chrome">{rankBadge}</span>}
          {pct > 0 && <span className="badge badge-danger">-{pct.toFixed(0)}%</span>}
          {product.isNewArrival && <span className="badge">NEW</span>}
        </div>

        {/* Wishlist Heart */}
        <motion.button
          whileTap={{ scale: 0.85 }}
          aria-label="Toggle Wishlist"
          onClick={() => toggleWishlist(product.id)}
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            width: 34,
            height: 34,
            borderRadius: '50%',
            background: 'rgba(5,5,5,0.78)',
            border: '1px solid rgba(192,192,192,0.28)',
            color: wished ? '#F87171' : '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Heart size={15} fill={wished ? '#F87171' : 'none'} />
        </motion.button>

        {/* Quick Actions Overlay */}
        <div
          style={{
            position: 'absolute',
            bottom: 10,
            left: 10,
            right: 10,
            display: 'flex',
            gap: 6,
          }}
        >
          {onQuickView && (
            <button
              onClick={() => onQuickView(product)}
              className="btn-outline btn-sm"
              style={{
                flex: 1,
                background: 'rgba(5,5,5,0.85)',
                backdropFilter: 'blur(6px)',
                padding: '7px 8px',
              }}
            >
              <Eye size={13} /> Quick View
            </button>
          )}
          <button
            disabled={!firstInStock}
            onClick={() => firstInStock && addToCart(firstInStock.id, 1, true)}
            className="btn-chrome btn-sm"
            style={{ flex: 1, padding: '7px 8px' }}
          >
            <ShoppingBag size={13} /> {firstInStock ? 'Add' : 'Sold Out'}
          </button>
        </div>
      </div>

      {/* Info */}
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
        <div style={{ fontSize: 10, color: '#969696', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
          {product.category?.name}
        </div>
        <Link
          to={`/product/${product.slug}`}
          style={{
            fontFamily: 'var(--font-heading)',
            fontWeight: 600,
            fontSize: 14,
            color: '#FFFFFF',
            lineHeight: 1.3,
          }}
        >
          {product.name}
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 'auto', paddingTop: 4 }}>
          <span className="mono-font" style={{ fontWeight: 700, fontSize: 14, color: '#F5F5F5' }}>
            {formatINR(finalPrice, config.currency)}
          </span>
          {pct > 0 && (
            <span
              className="mono-font"
              style={{ fontSize: 12, color: '#969696', textDecoration: 'line-through' }}
            >
              {formatINR(base, config.currency)}
            </span>
          )}
        </div>

        {(sizes.length > 0 || colors.length > 0) && (
          <div style={{ fontSize: 11, color: '#A0A0A0' }}>
            {sizes.length > 0 && <span>{sizes.join(' / ')}</span>}
            {sizes.length > 0 && colors.length > 0 && <span> · </span>}
            {colors.length > 0 && <span>{colors.join(', ')}</span>}
          </div>
        )}
      </div>
    </motion.article>
  );
}
