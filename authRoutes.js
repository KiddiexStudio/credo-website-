const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { z } = require('zod');
const prisma = require('../config/prisma');
const {
  requireAuth,
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
} = require('../middleware/auth');
const { logAudit } = require('../utils/audit');

const router = express.Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  fullName: z.string().min(2),
  phone: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function sanitizeUser(user) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    gstin: user.gstin,
    role: user.role?.name || 'CUSTOMER',
    createdAt: user.createdAt,
  };
}

router.post('/register', async (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const email = data.email.trim().toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const customerRole = await prisma.role.upsert({
      where: { name: 'CUSTOMER' },
      create: { name: 'CUSTOMER', description: 'Customer account' },
      update: {},
    });

    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName: data.fullName.trim(),
        phone: data.phone?.trim() || null,
        roleId: customerRole.id,
      },
      include: { role: true },
    });

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    await logAudit({
      userId: user.id,
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: user.id,
      req,
    });

    res.status(201).json({ user: sanitizeUser(user), token });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const email = data.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(data.password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = signAuthToken(user);
    setAuthCookie(res, token);

    await logAudit({
      userId: user.id,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user.id,
      req,
    });

    res.json({ user: sanitizeUser(user), token });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Logged out' });
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

router.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      fullName: z.string().min(2),
      phone: z.string().optional().nullable(),
      gstin: z.string().max(20).optional().nullable(),
    });
    const data = schema.parse(req.body);
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        fullName: data.fullName.trim(),
        phone: data.phone ? data.phone.trim() : null,
        gstin: data.gstin ? data.gstin.trim().toUpperCase() : null,
      },
      include: { role: true },
    });
    res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });

    // Always return generic response so account existence is not leaked
    if (!user) {
      return res.json({
        message: 'If an account matches that email, a password reset link/token has been issued.',
      });
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const resetTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const resetTokenExpiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: { resetTokenHash, resetTokenExpiresAt },
    });

    // Attempt email if SMTP configured; never expose raw token in production
    res.json({
      message: 'If an account matches that email, a password reset link/token has been issued.',
      ...(process.env.NODE_ENV !== 'production' ? { devResetToken: rawToken } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const schema = z.object({
      token: z.string().min(10),
      newPassword: z.string().min(8),
    });
    const data = schema.parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(data.token).digest('hex');

    const user = await prisma.user.findFirst({
      where: {
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: { gt: new Date() },
      },
    });

    if (!user) {
      return res.status(400).json({ error: 'Reset token is invalid or has expired' });
    }

    const passwordHash = await bcrypt.hash(data.newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
      },
    });

    res.json({ message: 'Password has been reset. You may now sign in.' });
  } catch (err) {
    next(err);
  }
});

// Address Management
router.get('/addresses', requireAuth, async (req, res, next) => {
  try {
    const addresses = await prisma.address.findMany({
      where: { userId: req.user.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    res.json({ addresses });
  } catch (err) {
    next(err);
  }
});

router.post('/addresses', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      label: z.string().default('Home'),
      fullName: z.string().min(2),
      phone: z.string().min(6),
      line1: z.string().min(3),
      line2: z.string().optional().nullable(),
      city: z.string().min(2),
      state: z.string().min(2),
      stateCode: z.string().optional().nullable(),
      postalCode: z.string().min(3),
      country: z.string().default('India'),
      gstin: z.string().optional().nullable(),
      isDefault: z.boolean().default(false),
    });
    const data = schema.parse(req.body);

    const addr = await prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.address.updateMany({
          where: { userId: req.user.id },
          data: { isDefault: false },
        });
      }
      return tx.address.create({
        data: {
          ...data,
          userId: req.user.id,
        },
      });
    });

    res.status(201).json({ address: addr });
  } catch (err) {
    next(err);
  }
});

router.put('/addresses/:id', requireAuth, async (req, res, next) => {
  try {
    const existing = await prisma.address.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!existing) return res.status(404).json({ error: 'Address not found' });

    const data = req.body;
    const addr = await prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.address.updateMany({
          where: { userId: req.user.id },
          data: { isDefault: false },
        });
      }
      return tx.address.update({
        where: { id: existing.id },
        data: {
          label: data.label ?? existing.label,
          fullName: data.fullName ?? existing.fullName,
          phone: data.phone ?? existing.phone,
          line1: data.line1 ?? existing.line1,
          line2: data.line2 !== undefined ? data.line2 : existing.line2,
          city: data.city ?? existing.city,
          state: data.state ?? existing.state,
          stateCode: data.stateCode !== undefined ? data.stateCode : existing.stateCode,
          postalCode: data.postalCode ?? existing.postalCode,
          country: data.country ?? existing.country,
          gstin: data.gstin !== undefined ? data.gstin : existing.gstin,
          isDefault: data.isDefault !== undefined ? Boolean(data.isDefault) : existing.isDefault,
        },
      });
    });

    res.json({ address: addr });
  } catch (err) {
    next(err);
  }
});

router.delete('/addresses/:id', requireAuth, async (req, res, next) => {
  try {
    const existing = await prisma.address.findFirst({
      where: { id: req.params.id, userId: req.user.id },
    });
    if (!existing) return res.status(404).json({ error: 'Address not found' });
    await prisma.address.delete({ where: { id: existing.id } });
    res.json({ message: 'Address deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
