const express = require('express');
const path = require('path');
const fs = require('fs');
const prisma = require('../config/prisma');
const { requireAuth } = require('../middleware/auth');
const { generateInvoicePDF, generateCreditNotePDF } = require('../invoices/pdfGenerator');

const router = express.Router();

// Customer: My Invoices List
router.get('/my', requireAuth, async (req, res, next) => {
  try {
    const invoices = await prisma.invoice.findMany({
      where: { order: { userId: req.user.id } },
      orderBy: { invoiceDate: 'desc' },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            paymentMethod: true,
            paymentStatus: true,
            createdAt: true,
          },
        },
        items: true,
        creditNotes: true,
      },
    });
    res.json({ invoices });
  } catch (err) {
    next(err);
  }
});

// Customer or Admin: View single invoice JSON (strictly authorized)
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.id },
      include: {
        order: true,
        items: true,
        creditNotes: true,
        emailLogs: { orderBy: { createdAt: 'desc' } },
        printJobs: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

    const isAdminOrStaff = ['ADMIN', 'STAFF'].includes(req.user.role.name);
    if (!isAdminOrStaff && invoice.order.userId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied to this invoice' });
    }

    res.json({ invoice });
  } catch (err) {
    next(err);
  }
});

// Customer or Admin: Download / View Invoice PDF (A4 or A5)
router.get('/:id/pdf', requireAuth, async (req, res, next) => {
  try {
    const format = req.query.format === 'A5' ? 'A5' : 'A4';
    const disposition = req.query.inline === 'true' ? 'inline' : 'attachment';

    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.id },
      include: { order: true, items: true },
    });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

    const isAdminOrStaff = ['ADMIN', 'STAFF'].includes(req.user.role.name);
    if (!isAdminOrStaff && invoice.order.userId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied to this invoice document' });
    }

    let relPath = format === 'A5' ? invoice.pdfPathA5 : invoice.pdfPathA4;
    let absPath = relPath ? path.join(__dirname, '..', relPath.replace(/^\//, '')) : null;

    if (!absPath || !fs.existsSync(absPath)) {
      relPath = await generateInvoicePDF(invoice, { format });
      await prisma.invoice.update({
        where: { id: invoice.id },
        data: format === 'A5' ? { pdfPathA5: relPath } : { pdfPathA4: relPath },
      });
      absPath = path.join(__dirname, '..', relPath.replace(/^\//, ''));
    }

    const safeFile = `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}-${format}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeFile}"`);
    fs.createReadStream(absPath).pipe(res);
  } catch (err) {
    next(err);
  }
});

// Customer or Admin: Download Credit Note PDF
router.get('/credit-notes/:id/pdf', requireAuth, async (req, res, next) => {
  try {
    const disposition = req.query.inline === 'true' ? 'inline' : 'attachment';
    const cn = await prisma.creditNote.findUnique({
      where: { id: req.params.id },
      include: {
        invoice: { include: { order: true, items: true } },
      },
    });
    if (!cn) return res.status(404).json({ error: 'Credit note not found' });

    const isAdminOrStaff = ['ADMIN', 'STAFF'].includes(req.user.role.name);
    if (!isAdminOrStaff && cn.invoice.order.userId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied to this credit note' });
    }

    let relPath = cn.pdfPath;
    let absPath = relPath ? path.join(__dirname, '..', relPath.replace(/^\//, '')) : null;
    if (!absPath || !fs.existsSync(absPath)) {
      relPath = await generateCreditNotePDF(cn, cn.invoice);
      await prisma.creditNote.update({ where: { id: cn.id }, data: { pdfPath: relPath } });
      absPath = path.join(__dirname, '..', relPath.replace(/^\//, ''));
    }

    const safeFile = `${cn.creditNoteNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeFile}"`);
    fs.createReadStream(absPath).pipe(res);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
