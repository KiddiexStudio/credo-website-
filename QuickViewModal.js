import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X, ShoppingBag, Zap } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { assetUrl, formatINR } from '../services/api';

export default function QuickViewModal({ product, onClose }) {
  const { addToCart, config } = useStore();
  const navigate = useNavigate();

  const variants = product?.variants || [];
  const sizes = Array.from(new Set(variants.map((v) => v.size)));
  const colors = Array.from(new Set(variants.map((v) => v.color)));

  const [selectedSize, setSelectedSize] = useState(sizes[0] || '');
  const [selectedColor, setSelectedColor] = useState(colors[0] || '');
  const [activeImage, setActiveImage] = useState(0);

  useEffect(() => {
    if (product) {
      const s = Array.from(new Set((product.variants || []).map((v) => v.size)));
      const c = Array.from(new Set((product.variants || []).map((v) => v.color)));
      setSelectedSize(s[0] || '');
      setSelectedColor(c[0] || '');
      setActiveImage(0);
    }
  }, [product]);

  if (!product) return null;

  const matchedVariant =
    variants.find((v) => v.size === selectedSize && v.color === selectedColor) || variants[0];
  const stock = matchedVariant?.inventory?.quantityAvailable || 0;
  const rawPrice = Number(matchedVariant?.price ?? product.basePrice ?? 0);
  const pct = Number(product.discountPercent || 0);
  const finalPrice = pct > 0 ? rawPrice * (1 - pct / 100) : rawPrice;
  const images = product.images || [];

  const handleBuyNow = async () => {
    if (!matchedVariant || stock <= 0) return;
    await addToCart(matchedVariant.id, 1, false);
    onClose();
    navigate('/checkout');
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.8)',
          backdropFilter: 'blur(6px)',
          zIndex: 2000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94 }}
          onClick={(e) => e.stopPropagation()}
          className="credo-card"
          style={{
            width: '100%',
            maxWidth: 820,
            maxHeight: '90vh',
            overflowY: 'auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            position: 'relative',
          }}
        >
          <button
            onClick={onClose}
            aria-label="Close Quick View"
            style={{
              position: 'absolute',
              top: 12,
              right: 12,
              zIndex: 10,
              background: 'rgba(5,5,5,0.85)',
              border: '1px solid rgba(192,192,192,0.3)',
              color: '#fff',
              width: 32,
              height: 32,
              borderRadius: '50%',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} />
          </button>

          {/* Photo */}
          <div style={{ background: '#050505', padding: 16 }}>
            <div style={{ aspectRatio: '3 / 4', overflow: 'hidden', background: '#0C0C0C' }}>
              {images[activeImage] && (
                <img
                  src={assetUrl(images[activeImage].url)}
                  alt={product.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
            </div>
            {images.length > 1 && (
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                {images.map((img, i) => (
                  <button
                    key={img.id || i}
                    onClick={() => setActiveImage(i)}
                    style={{
                      width: 52,
                      height: 64,
                      padding: 0,
                      border: i === activeImage ? '1px solid #C0C0C0' : '1px solid transparent',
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

          {/* Details */}
          <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 11, color: '#969696', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
              {product.category?.name}
            </div>
            <h2 className="heading-font" style={{ margin: 0, fontSize: 22 }}>
              {product.name}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="mono-font" style={{ fontSize: 20, fontWeight: 700 }}>
                {formatINR(finalPrice, config.currency)}
              </span>
              {pct > 0 && (
                <span className="mono-font" style={{ color: '#969696', textDecoration: 'line-through' }}>
                  {formatINR(rawPrice, config.currency)}
                </span>
              )}
            </div>

            <p style={{ fontSize: 13, color: '#A0A0A0', margin: 0, lineHeight: 1.6 }}>
              {product.shortDescription || product.description}
            </p>

            {/* Size */}
            {sizes.length > 0 && (
              <div>
                <div className="credo-label">Size</div>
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

            {/* Color */}
            {colors.length > 0 && (
              <div>
                <div className="credo-label">Colour</div>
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

            <div style={{ fontSize: 12, color: stock > 0 ? '#4ADE80' : '#F87171' }}>
              {matchedVariant
                ? stock > 0
                  ? `In Stock (${stock} available) · SKU: ${matchedVariant.sku}`
                  : 'Out of stock for selected variant'
                : 'Select size & colour'}
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 'auto', paddingTop: 10 }}>
              <button
                disabled={!matchedVariant || stock <= 0}
                onClick={async () => {
                  await addToCart(matchedVariant.id, 1, true);
                  onClose();
                }}
                className="btn-outline"
                style={{ flex: 1 }}
              >
                <ShoppingBag size={15} /> Add to Bag
              </button>
              <button
                disabled={!matchedVariant || stock <= 0}
                onClick={handleBuyNow}
                className="btn-chrome"
                style={{ flex: 1 }}
              >
                <Zap size={15} /> Buy Now
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
