require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');

const authRoutes = require('./routes/authRoutes');
const catalogRoutes = require('./routes/catalogRoutes');
const trendingRoutes = require('./routes/trendingRoutes');
const cartWishlistRoutes = require('./routes/cartWishlistRoutes');
const orderPaymentRoutes = require('./routes/orderPaymentRoutes');
const invoiceRoutes = require('./routes/invoiceRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    credentials: true,
  })
);

// Raw body parser exclusively for Razorpay & Stripe webhook signature verification
app.use('/api/payments/razorpay/webhook', express.raw({ type: 'application/json' }));
app.use('/api/payments/stripe/webhook', express.raw({ type: 'application/json' }));

app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

// Serve only public-safe upload folders (never expose private invoices/credit-notes/packing-slips statically!)
app.use('/uploads/products', express.static(path.join(__dirname, 'uploads', 'products')));
app.use('/uploads/social', express.static(path.join(__dirname, 'uploads', 'social')));
app.use('/uploads/banners', express.static(path.join(__dirname, 'uploads', 'banners')));
app.use('/assets', express.static(path.join(__dirname, 'assets')));

// Healthcheck
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'CREDO E-Commerce API', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/trending', trendingRoutes);
app.use('/api/shop', cartWishlistRoutes);
app.use('/api', orderPaymentRoutes);
app.use('/api/invoices', invoiceRoutes);
app.use('/api/admin', adminRoutes);

// Serve built Create React App client if present (without exposing private uploads)
const clientBuildDir = path.join(__dirname, '..', 'client', 'build');
if (fs.existsSync(clientBuildDir)) {
  app.use(express.static(clientBuildDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    res.sendFile(path.join(clientBuildDir, 'index.html'));
  });
}

app.use(errorHandler);

const PORT = Number(process.env.PORT || 5000);

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`CREDO API server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
