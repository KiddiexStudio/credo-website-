const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const LOGO_PATH = path.join(__dirname, '..', 'assets', 'credo-logo.jpg');
const UPLOADS_ROOT = path.join(__dirname, '..', 'uploads');

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function fmtMoney(val, currency = 'INR') {
  const num = Number(val || 0).toFixed(2);
  return `${currency === 'INR' ? 'INR ' : currency + ' '}${num}`;
}

function fmtDate(d) {
  if (!d) return '-';
  const dt = new Date(d);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function drawHorizontalLine(doc, y, x1, x2, color = '#D4D4D4', width = 0.6) {
  doc.save().strokeColor(color).lineWidth(width).moveTo(x1, y).lineTo(x2, y).stroke().restore();
}

function generateInvoicePDF(invoice, { format = 'A4' } = {}) {
  return new Promise((resolve, reject) => {
    try {
      const dir = path.join(UPLOADS_ROOT, 'invoices');
      ensureDir(dir);
      const safeNum = invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `${safeNum}-${format}.pdf`;
      const outPath = path.join(dir, filename);

      const isA5 = format === 'A5';
      const doc = new PDFDocument({
        size: isA5 ? 'A5' : 'A4',
        margin: isA5 ? 24 : 36,
      });

      const stream = fs.createWriteStream(outPath);
      doc.pipe(stream);

      const pageW = doc.page.width;
      const margin = doc.page.margins.left;
      const contentW = pageW - margin * 2;
      const rightEdge = pageW - margin;
      const seller = invoice.sellerSnapshot || {};
      const buyer = invoice.buyerSnapshot || {};
      const currency = invoice.currency || 'INR';

      // Top dark brand bar (crisp in B&W and colour)
      const barHeight = isA5 ? 54 : 72;
      doc.rect(0, 0, pageW, barHeight).fill('#0A0A0A');

      if (fs.existsSync(LOGO_PATH)) {
        const logoH = isA5 ? 36 : 48;
        const logoW = logoH; // Logo image is 1:1 square
        doc.image(LOGO_PATH, margin, (barHeight - logoH) / 2, {
          fit: [logoW, logoH],
        });
      }

      const titleX = margin + (isA5 ? 44 : 58);
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(isA5 ? 14 : 18)
        .text(seller.brandName || 'CREDO', titleX, isA5 ? 12 : 16);

      doc
        .fillColor('#C0C0C0')
        .font('Helvetica')
        .fontSize(isA5 ? 7 : 8.5)
        .text(
          seller.website || seller.instagramHandle || '@credo__clothing_',
          titleX,
          isA5 ? 30 : 38
        );

      const docTitle = invoice.isGstInvoice ? 'TAX INVOICE' : 'RETAIL INVOICE';
      doc
        .fillColor('#FFFFFF')
        .font('Helvetica-Bold')
        .fontSize(isA5 ? 11 : 14)
        .text(docTitle, margin, isA5 ? 15 : 22, {
          width: contentW,
          align: 'right',
        });

      doc
        .fillColor('#C0C0C0')
        .font('Helvetica')
        .fontSize(isA5 ? 7 : 8)
        .text(`ORIGINAL FOR RECIPIENT`, margin, isA5 ? 31 : 40, {
          width: contentW,
          align: 'right',
        });

      let y = barHeight + (isA5 ? 10 : 16);
      const baseFontSize = isA5 ? 7 : 8.5;
      const smallFontSize = isA5 ? 6.2 : 7.5;

      // Seller & Invoice Meta 2-column block
      const colW = contentW * 0.48;
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(baseFontSize).text('SOLD BY', margin, y);
      let sy = y + (isA5 ? 10 : 12);
      doc.font('Helvetica-Bold').fontSize(baseFontSize).text(seller.legalName || seller.brandName || 'CREDO', margin, sy, { width: colW });
      sy = doc.y + 2;

      const sellerLines = [
        seller.businessAddress,
        [seller.city, seller.state, seller.postalCode].filter(Boolean).join(', '),
        seller.country,
        seller.gstin ? `GSTIN: ${seller.gstin}` : 'GSTIN: Not Configured / Unregistered',
        seller.stateCode ? `State Code: ${seller.stateCode}` : null,
        seller.phone ? `Tel: ${seller.phone}` : null,
        seller.email ? `Email: ${seller.email}` : null,
      ].filter(Boolean);

      doc.font('Helvetica').fontSize(smallFontSize).fillColor('#333333');
      for (const line of sellerLines) {
        doc.text(line, margin, sy, { width: colW });
        sy = doc.y + 1.5;
      }

      // Invoice metadata right column
      const metaX = margin + contentW * 0.52;
      const metaW = contentW * 0.48;
      let my = y;
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(baseFontSize).text('INVOICE DETAILS', metaX, my);
      my += isA5 ? 10 : 12;

      const metaRows = [
        ['Invoice No:', invoice.invoiceNumber],
        ['Invoice Date:', fmtDate(invoice.invoiceDate)],
        ['Order No:', invoice.order?.orderNumber || '-'],
        ['Order Date:', fmtDate(invoice.order?.createdAt)],
        ['Payment Method:', invoice.paymentMethodLabel],
        ['Payment Status:', invoice.paymentStatusLabel],
        ['Supply Type:', invoice.supplyType],
        ['Place of Supply:', invoice.placeOfSupply || '-'],
      ];
      if (invoice.order?.trackingNumber) {
        metaRows.push(['Tracking Ref:', `${invoice.order.courierName || ''} ${invoice.order.trackingNumber}`.trim()]);
      }

      for (const [label, val] of metaRows) {
        doc.font('Helvetica').fontSize(smallFontSize).fillColor('#555555').text(label, metaX, my, { width: metaW * 0.45 });
        doc.font('Helvetica-Bold').fontSize(smallFontSize).fillColor('#111111').text(String(val), metaX + metaW * 0.45, my, {
          width: metaW * 0.55,
          align: 'right',
        });
        my += isA5 ? 9 : 11.5;
      }

      y = Math.max(sy, my) + (isA5 ? 8 : 12);
      drawHorizontalLine(doc, y, margin, rightEdge, '#111111', 0.8);
      y += isA5 ? 6 : 10;

      // Billing & Shipping Addresses
      const bill = buyer.billingAddress || {};
      const ship = buyer.shippingAddress || {};

      doc.font('Helvetica-Bold').fontSize(baseFontSize).fillColor('#111111').text('BILL TO', margin, y);
      doc.font('Helvetica-Bold').fontSize(baseFontSize).fillColor('#111111').text('SHIP TO', metaX, y);
      y += isA5 ? 10 : 12;

      const formatAddr = (a) =>
        [
          a.fullName || buyer.fullName,
          a.line1,
          a.line2,
          [a.city, a.state, a.postalCode].filter(Boolean).join(', '),
          a.country,
          a.phone ? `Tel: ${a.phone}` : buyer.phone ? `Tel: ${buyer.phone}` : null,
        ].filter(Boolean);

      const billLines = formatAddr(bill);
      if (buyer.email) billLines.push(`Email: ${buyer.email}`);
      if (buyer.gstin) billLines.push(`Customer GSTIN: ${buyer.gstin}`);

      const shipLines = formatAddr(ship);

      let by = y;
      doc.font('Helvetica').fontSize(smallFontSize).fillColor('#222222');
      for (const l of billLines) {
        doc.text(l, margin, by, { width: colW });
        by = doc.y + 1.5;
      }

      let shy = y;
      for (const l of shipLines) {
        doc.text(l, metaX, shy, { width: metaW });
        shy = doc.y + 1.5;
      }

      y = Math.max(by, shy) + (isA5 ? 8 : 14);

      // Items Table Header
      const colWidths = isA5
        ? [contentW * 0.30, contentW * 0.12, contentW * 0.08, contentW * 0.13, contentW * 0.11, contentW * 0.12, contentW * 0.14]
        : [contentW * 0.29, contentW * 0.13, contentW * 0.07, contentW * 0.13, contentW * 0.11, contentW * 0.13, contentW * 0.14];

      const rowH = isA5 ? 16 : 20;
      doc.rect(margin, y, contentW, rowH).fill('#151515');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(smallFontSize);

      const headers = ['Item', 'SKU / HSN', 'Qty', 'Unit Price', 'Discount', 'Tax', 'Total'];
      let cx = margin + 4;
      headers.forEach((h, idx) => {
        const align = idx >= 2 ? 'right' : 'left';
        doc.text(h, cx, y + (isA5 ? 5 : 6), { width: colWidths[idx] - 6, align });
        cx += colWidths[idx];
      });
      y += rowH + 4;

      // Items Rows
      const items = invoice.items || [];
      for (const item of items) {
        if (y > doc.page.height - (isA5 ? 120 : 160)) {
          doc.addPage();
          y = doc.page.margins.top;
        }

        const itemTax = Number(item.cgstAmount || 0) + Number(item.sgstAmount || 0) + Number(item.igstAmount || 0);
        const variantLabel = [item.size, item.color].filter(Boolean).join(' / ');
        const nameText = variantLabel ? `${item.productName}\n(${variantLabel})` : item.productName;
        const skuText = `${item.sku}\nHSN: ${item.hsnCode}`;

        doc.fillColor('#111111').font('Helvetica-Bold').fontSize(smallFontSize);
        const startRowY = y;
        let rx = margin + 4;

        doc.text(nameText, rx, startRowY, { width: colWidths[0] - 6 });
        const nameEnd = doc.y;
        rx += colWidths[0];

        doc.font('Helvetica').fillColor('#444444');
        doc.text(skuText, rx, startRowY, { width: colWidths[1] - 6 });
        const skuEnd = doc.y;
        rx += colWidths[1];

        doc.fillColor('#111111');
        doc.text(String(item.quantity), rx, startRowY, { width: colWidths[2] - 6, align: 'right' });
        rx += colWidths[2];
        doc.text(Number(item.unitPrice).toFixed(2), rx, startRowY, { width: colWidths[3] - 6, align: 'right' });
        rx += colWidths[3];
        doc.text(Number(item.discountAmount).toFixed(2), rx, startRowY, { width: colWidths[4] - 6, align: 'right' });
        rx += colWidths[4];

        const taxLabel = item.taxRate > 0 ? `${itemTax.toFixed(2)}\n(${Number(item.taxRate).toFixed(0)}%)` : '0.00';
        doc.text(taxLabel, rx, startRowY, { width: colWidths[5] - 6, align: 'right' });
        rx += colWidths[5];

        doc.font('Helvetica-Bold').text(Number(item.totalAmount).toFixed(2), rx, startRowY, {
          width: colWidths[6] - 6,
          align: 'right',
        });

        y = Math.max(nameEnd, skuEnd, doc.y) + 5;
        drawHorizontalLine(doc, y, margin, rightEdge, '#E2E2E2', 0.5);
        y += 4;
      }

      y += isA5 ? 4 : 8;
      if (y > doc.page.height - (isA5 ? 120 : 160)) {
        doc.addPage();
        y = doc.page.margins.top;
      }

      // Totals Section (Right aligned) + Amount in words (Left)
      const totalsW = contentW * 0.45;
      const totalsX = rightEdge - totalsW;
      const wordsW = contentW * 0.50;

      let wy = y;
      doc.font('Helvetica-Bold').fontSize(smallFontSize).fillColor('#111111').text('AMOUNT IN WORDS', margin, wy);
      wy += isA5 ? 9 : 11;
      doc.font('Helvetica').fontSize(smallFontSize).fillColor('#333333').text(invoice.amountInWords, margin, wy, { width: wordsW });
      wy = doc.y + (isA5 ? 8 : 12);

      if (invoice.taxDisclaimer) {
        doc.font('Helvetica-Oblique').fontSize(smallFontSize - 0.5).fillColor('#555555').text(invoice.taxDisclaimer, margin, wy, {
          width: wordsW,
        });
      }

      let ty = y;
      const summaryRows = [
        ['Subtotal:', fmtMoney(invoice.subtotal, currency)],
        ['Product Discounts:', `-${fmtMoney(invoice.productDiscount, currency)}`],
        ['Coupon Discount:', `-${fmtMoney(invoice.couponDiscount, currency)}`],
        ['Shipping:', fmtMoney(invoice.shippingCharge, currency)],
        ['Taxable Value:', fmtMoney(invoice.taxableAmount, currency)],
      ];

      if (Number(invoice.cgstAmount) > 0 || Number(invoice.sgstAmount) > 0) {
        summaryRows.push(['CGST:', fmtMoney(invoice.cgstAmount, currency)]);
        summaryRows.push(['SGST:', fmtMoney(invoice.sgstAmount, currency)]);
      }
      if (Number(invoice.igstAmount) > 0) {
        summaryRows.push(['IGST:', fmtMoney(invoice.igstAmount, currency)]);
      }
      if (Number(invoice.totalTax) === 0) {
        summaryRows.push(['Tax:', fmtMoney(0, currency)]);
      }

      for (const [k, v] of summaryRows) {
        doc.font('Helvetica').fontSize(smallFontSize).fillColor('#444444').text(k, totalsX, ty, { width: totalsW * 0.52 });
        doc.font('Helvetica').fontSize(smallFontSize).fillColor('#111111').text(v, totalsX + totalsW * 0.52, ty, {
          width: totalsW * 0.48,
          align: 'right',
        });
        ty += isA5 ? 9.5 : 12;
      }

      drawHorizontalLine(doc, ty + 2, totalsX, rightEdge, '#111111', 0.8);
      ty += 6;
      doc.font('Helvetica-Bold').fontSize(isA5 ? 8.5 : 10.5).fillColor('#050505').text('GRAND TOTAL:', totalsX, ty, {
        width: totalsW * 0.52,
      });
      doc.text(fmtMoney(invoice.totalAmount, currency), totalsX + totalsW * 0.52, ty, {
        width: totalsW * 0.48,
        align: 'right',
      });
      ty += isA5 ? 14 : 18;

      // Footer
      const footerY = Math.max(ty, doc.y) + (isA5 ? 10 : 18);
      drawHorizontalLine(doc, footerY, margin, rightEdge, '#D4D4D4', 0.6);
      let fy = footerY + 6;

      if (seller.returnPolicyText) {
        doc.font('Helvetica-Bold').fontSize(smallFontSize).fillColor('#111111').text('Return & Exchange Policy:', margin, fy);
        doc.font('Helvetica').fontSize(smallFontSize - 0.5).fillColor('#444444').text(seller.returnPolicyText, margin, fy + 9, {
          width: contentW * 0.62,
        });
      }

      if (seller.authorizedSignatory) {
        doc
          .font('Helvetica-Bold')
          .fontSize(smallFontSize)
          .fillColor('#111111')
          .text(`For ${seller.legalName || seller.brandName || 'CREDO'}`, rightEdge - 140, fy, {
            width: 140,
            align: 'right',
          });
        doc
          .font('Helvetica')
          .fontSize(smallFontSize - 0.5)
          .fillColor('#555555')
          .text(seller.authorizedSignatory, rightEdge - 140, fy + 22, {
            width: 140,
            align: 'right',
          });
      }

      doc
        .font('Helvetica-Bold')
        .fontSize(smallFontSize)
        .fillColor('#111111')
        .text('THANK YOU FOR SHOPPING WITH CREDO', margin, doc.page.height - (isA5 ? 24 : 34), {
          width: contentW,
          align: 'center',
        });

      doc.end();

      stream.on('finish', () => resolve(`/uploads/invoices/${filename}`));
      stream.on('error', reject);
    } catch (err) {
      reject(err);
    }
  });
}

function generatePackingSlipPDF(packingSlip, order, seller) {
  return new Promise((resolve, reject) => {
    try {
      const dir = path.join(UPLOADS_ROOT, 'packing-slips');
      ensureDir(dir);
      const safeNum = packingSlip.slipNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `${safeNum}.pdf`;
      const outPath = path.join(dir, filename);

      const doc = new PDFDocument({ size: 'A5', margin: 24 });
      const stream = fs.createWriteStream(outPath);
      doc.pipe(stream);

      const pageW = doc.page.width;
      const margin = doc.page.margins.left;
      const contentW = pageW - margin * 2;
      const rightEdge = pageW - margin;

      doc.rect(0, 0, pageW, 50).fill('#0A0A0A');
      if (fs.existsSync(LOGO_PATH)) {
        doc.image(LOGO_PATH, margin, 8, { fit: [34, 34] });
      }
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(13).text(seller?.brandName || 'CREDO', margin + 42, 11);
      doc.fillColor('#C0C0C0').font('Helvetica').fontSize(7).text('INTERNAL FULFILLMENT DOCUMENT', margin + 42, 27);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(11).text('PACKING SLIP', margin, 17, {
        width: contentW,
        align: 'right',
      });

      let y = 62;
      const ship = packingSlip.shippingAddress || {};
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(8).text(`Slip No: ${packingSlip.slipNumber}`, margin, y);
      doc.text(`Order No: ${order.orderNumber}`, margin, y, { width: contentW, align: 'right' });
      y += 14;

      doc.font('Helvetica-Bold').fontSize(7.5).text('SHIP TO:', margin, y);
      y += 10;
      const shipLines = [
        ship.fullName,
        ship.line1,
        ship.line2,
        [ship.city, ship.state, ship.postalCode].filter(Boolean).join(', '),
        ship.country,
        ship.phone ? `Tel: ${ship.phone}` : null,
      ].filter(Boolean);
      doc.font('Helvetica').fontSize(7).fillColor('#333333');
      for (const l of shipLines) {
        doc.text(l, margin, y);
        y = doc.y + 1.5;
      }

      y += 10;
      const showPrices = !packingSlip.hidePrices;
      const widths = showPrices
        ? [contentW * 0.36, contentW * 0.22, contentW * 0.16, contentW * 0.10, contentW * 0.16]
        : [contentW * 0.42, contentW * 0.24, contentW * 0.22, contentW * 0.12];

      doc.rect(margin, y, contentW, 16).fill('#151515');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7);
      const hdrs = showPrices
        ? ['Product', 'SKU', 'Size / Color', 'Qty', 'Price']
        : ['Product', 'SKU', 'Size / Color', 'Qty'];
      let cx = margin + 4;
      hdrs.forEach((h, i) => {
        doc.text(h, cx, y + 5, { width: widths[i] - 6, align: i >= 3 ? 'right' : 'left' });
        cx += widths[i];
      });
      y += 20;

      const items = packingSlip.itemsJson || [];
      for (const item of items) {
        let rx = margin + 4;
        const startY = y;
        doc.fillColor('#111111').font('Helvetica-Bold').fontSize(7);
        doc.text(item.productName, rx, startY, { width: widths[0] - 6 });
        const e1 = doc.y;
        rx += widths[0];
        doc.font('Helvetica').text(item.sku, rx, startY, { width: widths[1] - 6 });
        const e2 = doc.y;
        rx += widths[1];
        doc.text(`${item.size} / ${item.color}`, rx, startY, { width: widths[2] - 6 });
        rx += widths[2];
        doc.font('Helvetica-Bold').text(String(item.quantity), rx, startY, { width: widths[3] - 6, align: 'right' });
        if (showPrices) {
          rx += widths[3];
          doc.font('Helvetica').text(Number(item.totalAmount || 0).toFixed(2), rx, startY, {
            width: widths[4] - 6,
            align: 'right',
          });
        }
        y = Math.max(e1, e2, doc.y) + 5;
        drawHorizontalLine(doc, y, margin, rightEdge, '#E2E2E2', 0.5);
        y += 4;
      }

      y += 10;
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#111111').text('PACKING VERIFICATION CHECKLIST', margin, y);
      y += 11;
      doc.font('Helvetica').fontSize(7).fillColor('#333333');
      const checks = [
        '[  ] Products picked & inspected',
        '[  ] Sizes & colours verified',
        '[  ] Printed Tax/Retail Invoice inserted inside parcel',
        '[  ] Package sealed & shipping label attached',
      ];
      for (const c of checks) {
        doc.text(c, margin, y);
        y += 10;
      }

      doc.end();
      stream.on('finish', () => resolve(`/uploads/packing-slips/${filename}`));
      stream.on('error', reject);
    } catch (err) {
      reject(err);
    }
  });
}

function generateCreditNotePDF(creditNote, invoice) {
  return new Promise((resolve, reject) => {
    try {
      const dir = path.join(UPLOADS_ROOT, 'credit-notes');
      ensureDir(dir);
      const safeNum = creditNote.creditNoteNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `${safeNum}.pdf`;
      const outPath = path.join(dir, filename);

      const doc = new PDFDocument({ size: 'A4', margin: 36 });
      const stream = fs.createWriteStream(outPath);
      doc.pipe(stream);

      const pageW = doc.page.width;
      const margin = doc.page.margins.left;
      const contentW = pageW - margin * 2;
      const rightEdge = pageW - margin;
      const seller = invoice.sellerSnapshot || {};
      const buyer = invoice.buyerSnapshot || {};
      const currency = invoice.currency || 'INR';

      doc.rect(0, 0, pageW, 68).fill('#0A0A0A');
      if (fs.existsSync(LOGO_PATH)) {
        doc.image(LOGO_PATH, margin, 12, { fit: [44, 44] });
      }
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(17).text(seller.brandName || 'CREDO', margin + 54, 15);
      doc.fillColor('#C0C0C0').font('Helvetica').fontSize(8.5).text(seller.legalName || 'CREDO Streetwear', margin + 54, 37);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(14).text('CREDIT NOTE', margin, 22, {
        width: contentW,
        align: 'right',
      });

      let y = 84;
      doc.fillColor('#111111').font('Helvetica-Bold').fontSize(9).text(`Credit Note No: ${creditNote.creditNoteNumber}`, margin, y);
      doc.text(`Issued Date: ${fmtDate(creditNote.issuedAt)}`, margin, y, { width: contentW, align: 'right' });
      y += 14;
      doc.font('Helvetica').fontSize(8.5).text(`Original Invoice No: ${invoice.invoiceNumber} (${fmtDate(invoice.invoiceDate)})`, margin, y);
      doc.text(`Order No: ${invoice.order?.orderNumber || '-'}`, margin, y, { width: contentW, align: 'right' });
      y += 16;
      doc.text(`Customer: ${buyer.fullName || '-'} (${buyer.email || '-'})`, margin, y);
      y += 14;
      doc.font('Helvetica-Bold').text(`Reason: ${creditNote.reason}`, margin, y);
      y += 18;

      drawHorizontalLine(doc, y, margin, rightEdge, '#111111', 0.8);
      y += 10;

      doc.rect(margin, y, contentW, 20).fill('#151515');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
      doc.text('Credited Item / Description', margin + 6, y + 6, { width: contentW * 0.55 });
      doc.text('Qty', margin + contentW * 0.58, y + 6, { width: contentW * 0.12, align: 'right' });
      doc.text('Amount', margin + contentW * 0.72, y + 6, { width: contentW * 0.25, align: 'right' });
      y += 26;

      const items = Array.isArray(creditNote.itemsJson) ? creditNote.itemsJson : [];
      doc.fillColor('#111111').font('Helvetica').fontSize(8.5);
      for (const it of items) {
        doc.text(it.productName || it.description || 'Order Refund Adjustment', margin + 6, y, { width: contentW * 0.55 });
        doc.text(String(it.quantity || 1), margin + contentW * 0.58, y, { width: contentW * 0.12, align: 'right' });
        doc.text(fmtMoney(it.amount ?? creditNote.refundAmount, currency), margin + contentW * 0.72, y, {
          width: contentW * 0.25,
          align: 'right',
        });
        y = doc.y + 8;
        drawHorizontalLine(doc, y, margin, rightEdge, '#E2E2E2', 0.5);
        y += 6;
      }

      y += 12;
      doc.font('Helvetica-Bold').fontSize(9).text(`Taxable Adjustment: ${fmtMoney(creditNote.taxableAmount, currency)}`, margin, y, {
        width: contentW,
        align: 'right',
      });
      y += 13;
      doc.text(`Tax Adjustment: ${fmtMoney(creditNote.totalTax, currency)}`, margin, y, {
        width: contentW,
        align: 'right',
      });
      y += 15;
      doc.fontSize(11).text(`TOTAL CREDIT / REFUND: ${fmtMoney(creditNote.refundAmount, currency)}`, margin, y, {
        width: contentW,
        align: 'right',
      });
      y += 18;
      doc.font('Helvetica').fontSize(8.5).text(`Amount in Words: ${creditNote.amountInWords}`, margin, y);

      doc.end();
      stream.on('finish', () => resolve(`/uploads/credit-notes/${filename}`));
      stream.on('error', reject);
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  generateInvoicePDF,
  generatePackingSlipPDF,
  generateCreditNotePDF,
};
