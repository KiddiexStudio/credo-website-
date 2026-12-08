import React from 'react';
import { X, Download, Printer } from 'lucide-react';
import api, { formatINR } from '../services/api';

export async function downloadProtectedPdf(endpoint, filename) {
  const res = await api.get(endpoint, { responseType: 'blob' });
  const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => window.URL.revokeObjectURL(blobUrl), 3000);
}

export async function openPrintPdfWindow(endpoint) {
  const res = await api.get(endpoint, { responseType: 'blob' });
  const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  const win = window.open(blobUrl, '_blank');
  if (win) {
    win.onload = () => {
      win.focus();
      win.print();
    };
  }
}

export default function InvoiceViewerModal({ invoice, onClose }) {
  if (!invoice) return null;
  const seller = invoice.sellerSnapshot || {};
  const buyer = invoice.buyerSnapshot || {};
  const bill = buyer.billingAddress || {};
  const ship = buyer.shippingAddress || {};
  const currency = invoice.currency || 'INR';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.85)',
        zIndex: 2500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 880,
          maxHeight: '92vh',
          overflowY: 'auto',
          background: '#FFFFFF',
          color: '#111111',
          borderRadius: 4,
          boxShadow: '0 24px 72px rgba(0,0,0,0.75)',
        }}
      >
        {/* Top Action Bar */}
        <div
          className="no-print"
          style={{
            background: '#0C0C0C',
            color: '#FFFFFF',
            padding: '12px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            position: 'sticky',
            top: 0,
          }}
        >
          <span className="mono-font" style={{ fontSize: 13 }}>
            {invoice.invoiceNumber}
          </span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="btn-outline btn-sm"
              onClick={() =>
                downloadProtectedPdf(
                  `/invoices/${invoice.id}/pdf?format=A4`,
                  `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}-A4.pdf`
                )
              }
            >
              <Download size={13} /> PDF (A4)
            </button>
            <button
              className="btn-outline btn-sm"
              onClick={() =>
                downloadProtectedPdf(
                  `/invoices/${invoice.id}/pdf?format=A5`,
                  `${invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}-A5.pdf`
                )
              }
            >
              <Download size={13} /> PDF (A5)
            </button>
            <button
              className="btn-chrome btn-sm"
              onClick={() => openPrintPdfWindow(`/invoices/${invoice.id}/pdf?format=A4&inline=true`)}
            >
              <Printer size={13} /> Print Invoice
            </button>
            <button
              onClick={onClose}
              style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Printable Invoice Sheet */}
        <div className="printable-sheet" style={{ padding: 32 }}>
          <div
            style={{
              background: '#050505',
              color: '#FFFFFF',
              padding: '18px 24px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 24,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <img
                src="/assets/credo-logo.jpg"
                alt="CREDO Logo"
                style={{ width: 52, height: 52, objectFit: 'contain' }}
              />
              <div>
                <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '0.18em' }}>
                  {seller.brandName || 'CREDO'}
                </div>
                <div style={{ fontSize: 11, color: '#C0C0C0' }}>
                  {seller.website || seller.instagramHandle || '@credo__clothing_'}
                </div>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '0.1em' }}>
                {invoice.isGstInvoice ? 'TAX INVOICE' : 'RETAIL INVOICE'}
              </div>
              <div style={{ fontSize: 11, color: '#C0C0C0' }}>ORIGINAL FOR RECIPIENT</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, fontSize: 12, marginBottom: 20 }}>
            <div>
              <strong>SOLD BY</strong>
              <div style={{ marginTop: 6, fontWeight: 700 }}>{seller.legalName || seller.brandName || 'CREDO'}</div>
              {seller.businessAddress && <div>{seller.businessAddress}</div>}
              {(seller.city || seller.state) && (
                <div>
                  {[seller.city, seller.state, seller.postalCode].filter(Boolean).join(', ')}
                </div>
              )}
              <div>
                {seller.gstin ? `GSTIN: ${seller.gstin}` : 'GSTIN: Not Configured / Unregistered'}
              </div>
              {seller.phone && <div>Tel: {seller.phone}</div>}
              {seller.email && <div>Email: {seller.email}</div>}
            </div>

            <div style={{ textAlign: 'right' }}>
              <strong>INVOICE INFORMATION</strong>
              <div style={{ marginTop: 6 }}>Invoice No: <strong>{invoice.invoiceNumber}</strong></div>
              <div>Invoice Date: {new Date(invoice.invoiceDate).toLocaleDateString('en-IN')}</div>
              <div>Order No: <strong>{invoice.order?.orderNumber}</strong></div>
              <div>Payment Method: {invoice.paymentMethodLabel}</div>
              <div>Payment Status: <strong>{invoice.paymentStatusLabel}</strong></div>
              <div>Supply Type: {invoice.supplyType} ({invoice.placeOfSupply})</div>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 24,
              fontSize: 12,
              padding: '14px 0',
              borderTop: '1px solid #222',
              borderBottom: '1px solid #ddd',
              marginBottom: 20,
            }}
          >
            <div>
              <strong>BILL TO</strong>
              <div style={{ marginTop: 4 }}>{bill.fullName || buyer.fullName}</div>
              <div>{bill.line1} {bill.line2}</div>
              <div>{[bill.city, bill.state, bill.postalCode].filter(Boolean).join(', ')}</div>
              <div>{bill.country}</div>
              {buyer.email && <div>Email: {buyer.email}</div>}
              {buyer.gstin && <div>Customer GSTIN: {buyer.gstin}</div>}
            </div>
            <div>
              <strong>SHIP TO</strong>
              <div style={{ marginTop: 4 }}>{ship.fullName || buyer.fullName}</div>
              <div>{ship.line1} {ship.line2}</div>
              <div>{[ship.city, ship.state, ship.postalCode].filter(Boolean).join(', ')}</div>
              <div>{ship.country}</div>
              {ship.phone && <div>Tel: {ship.phone}</div>}
            </div>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, marginBottom: 20 }}>
            <thead>
              <tr style={{ background: '#151515', color: '#FFFFFF' }}>
                <th style={{ padding: 8, textAlign: 'left' }}>Item</th>
                <th style={{ padding: 8, textAlign: 'left' }}>SKU / HSN</th>
                <th style={{ padding: 8, textAlign: 'right' }}>Qty</th>
                <th style={{ padding: 8, textAlign: 'right' }}>Unit Price</th>
                <th style={{ padding: 8, textAlign: 'right' }}>Discount</th>
                <th style={{ padding: 8, textAlign: 'right' }}>Tax</th>
                <th style={{ padding: 8, textAlign: 'right' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {(invoice.items || []).map((item) => {
                const itemTax =
                  Number(item.cgstAmount || 0) +
                  Number(item.sgstAmount || 0) +
                  Number(item.igstAmount || 0);
                return (
                  <tr key={item.id} style={{ borderBottom: '1px solid #e5e5e5' }}>
                    <td style={{ padding: 8 }}>
                      <strong>{item.productName}</strong>
                      <div style={{ fontSize: 11, color: '#555' }}>
                        {item.size} / {item.color}
                      </div>
                    </td>
                    <td style={{ padding: 8 }}>
                      {item.sku}
                      <div style={{ fontSize: 11, color: '#555' }}>HSN: {item.hsnCode}</div>
                    </td>
                    <td style={{ padding: 8, textAlign: 'right' }}>{item.quantity}</td>
                    <td style={{ padding: 8, textAlign: 'right' }}>{Number(item.unitPrice).toFixed(2)}</td>
                    <td style={{ padding: 8, textAlign: 'right' }}>{Number(item.discountAmount).toFixed(2)}</td>
                    <td style={{ padding: 8, textAlign: 'right' }}>
                      {itemTax.toFixed(2)} ({Number(item.taxRate).toFixed(0)}%)
                    </td>
                    <td style={{ padding: 8, textAlign: 'right', fontWeight: 700 }}>
                      {Number(item.totalAmount).toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, fontSize: 12 }}>
            <div>
              <strong>AMOUNT IN WORDS</strong>
              <p style={{ margin: '4px 0 12px' }}>{invoice.amountInWords}</p>
              {invoice.taxDisclaimer && (
                <p style={{ fontSize: 11, color: '#555', fontStyle: 'italic' }}>{invoice.taxDisclaimer}</p>
              )}
              {invoice.creditNotes?.length > 0 && (
                <div style={{ marginTop: 12, padding: 10, border: '1px solid #ddd' }}>
                  <strong>Credit Notes Linked:</strong>
                  {invoice.creditNotes.map((cn) => (
                    <div key={cn.id} style={{ marginTop: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>{cn.creditNoteNumber} (-{formatINR(cn.refundAmount, currency)})</span>
                      <button
                        className="btn-outline btn-sm"
                        style={{ color: '#111', borderColor: '#111' }}
                        onClick={() =>
                          downloadProtectedPdf(
                            `/invoices/credit-notes/${cn.id}/pdf`,
                            `${cn.creditNoteNumber}.pdf`
                          )
                        }
                      >
                        Download
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Subtotal:</span>
                <span>{formatINR(invoice.subtotal, currency)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Product Discounts:</span>
                <span>-{formatINR(invoice.productDiscount, currency)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Coupon Discount:</span>
                <span>-{formatINR(invoice.couponDiscount, currency)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Shipping:</span>
                <span>{formatINR(invoice.shippingCharge, currency)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Taxable Value:</span>
                <span>{formatINR(invoice.taxableAmount, currency)}</span>
              </div>
              {Number(invoice.cgstAmount) > 0 && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>CGST:</span>
                    <span>{formatINR(invoice.cgstAmount, currency)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>SGST:</span>
                    <span>{formatINR(invoice.sgstAmount, currency)}</span>
                  </div>
                </>
              )}
              {Number(invoice.igstAmount) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>IGST:</span>
                  <span>{formatINR(invoice.igstAmount, currency)}</span>
                </div>
              )}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  borderTop: '2px solid #111',
                  paddingTop: 8,
                  marginTop: 4,
                  fontSize: 15,
                  fontWeight: 800,
                }}
              >
                <span>GRAND TOTAL:</span>
                <span>{formatINR(invoice.totalAmount, currency)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
