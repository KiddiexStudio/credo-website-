import React, { useState, useEffect, useCallback } from 'react';
import {
  Printer,
  Download,
  Eye,
  Mail,
  RefreshCw,
  CheckSquare,
  Square,
  FileMinus,
  Search,
  PackageCheck,
} from 'lucide-react';
import api, { formatINR } from '../services/api';
import { useToast } from '../context/ToastContext';
import InvoiceViewerModal, {
  downloadProtectedPdf,
  openPrintPdfWindow,
} from '../invoices/InvoiceViewerModal';

export function AdminInvoicesPanel({ metrics, onRefreshAnalytics }) {
  const { showToast } = useToast();
  const [invoices, setInvoices] = useState([]);
  const [creditNotes, setCreditNotes] = useState([]);
  const [cancelledReview, setCancelledReview] = useState([]);
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [viewInvoice, setViewInvoice] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  const loadInvoices = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const res = await api.get(`/admin/invoices?${params.toString()}`);
      setInvoices(res.data.invoices || []);
      setCreditNotes(res.data.creditNotes || []);
      setCancelledReview(res.data.cancelledOrdersReview || []);
    } catch (err) {
      showToast('Failed to load invoices', 'error');
    }
  }, [q, from, to, showToast]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const handleResendEmail = async (invoiceId) => {
    try {
      const res = await api.post(`/admin/invoices/${invoiceId}/resend-email`);
      const log = res.data.emailLog;
      if (log.status === 'SENT') {
        showToast('Invoice email sent!', 'success');
      } else {
        showToast(`Email status: ${log.status} — ${log.errorMessage || ''}`, 'error');
      }
      loadInvoices();
      onRefreshAnalytics?.();
    } catch (err) {
      showToast(err.response?.data?.error || 'Email resend failed', 'error');
    }
  };

  const handleIssueCreditNote = async (invoice) => {
    const amtStr = window.prompt(
      `Enter refund/credit amount for ${invoice.invoiceNumber} (Max ${Number(invoice.totalAmount).toFixed(2)}):`,
      String(Number(invoice.totalAmount))
    );
    if (!amtStr) return;
    const reason = window.prompt('Reason for Credit Note / Refund:');
    if (!reason) return;
    try {
      const res = await api.post(`/admin/invoices/${invoice.id}/credit-note`, {
        refundAmount: Number(amtStr),
        reason,
      });
      showToast(`Credit Note ${res.data.creditNote.creditNoteNumber} issued!`, 'success');
      loadInvoices();
      onRefreshAnalytics?.();
    } catch (err) {
      showToast(err.response?.data?.error || 'Credit Note error', 'error');
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkPrint = async () => {
    if (selectedIds.length === 0) {
      showToast('Select at least one invoice to bulk print', 'info');
      return;
    }
    for (const id of selectedIds) {
      await openPrintPdfWindow(`/invoices/${id}/pdf?format=A4&inline=true`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Invoice KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
        <StatCard label="Total Invoices" value={metrics?.totalInvoices ?? invoices.length} />
        <StatCard label="Generated Today" value={metrics?.invoicesToday ?? 0} />
        <StatCard label="Pending Print Jobs" value={metrics?.pendingPrintJobs ?? 0} warn />
        <StatCard label="Printed Invoices" value={metrics?.printedJobs ?? 0} ok />
        <StatCard label="Queued/Unconfigured Email" value={metrics?.queuedEmails ?? 0} />
        <StatCard label="Failed Emails" value={metrics?.failedEmails ?? 0} danger />
        <StatCard label="Credit Notes" value={metrics?.creditNotesCount ?? creditNotes.length} />
        <StatCard label="Cancelled w/ Invoice" value={cancelledReview.length} warn />
      </div>

      {/* Search & Filter */}
      <div className="credo-card" style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
        <div style={{ flex: 2, minWidth: 220 }}>
          <label className="credo-label">Search Invoice / Order / Customer</label>
          <input
            className="credo-input"
            placeholder="CREDO/2026-27/0001 or ORD-... or customer email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div>
          <label className="credo-label">From Date</label>
          <input type="date" className="credo-input" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="credo-label">To Date</label>
          <input type="date" className="credo-input" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <button onClick={loadInvoices} className="btn-outline btn-sm">
          <Search size={13} /> Filter
        </button>
        <button onClick={handleBulkPrint} className="btn-chrome btn-sm">
          <Printer size={13} /> Bulk Print ({selectedIds.length})
        </button>
      </div>

      {/* Invoices Table */}
      <div className="credo-card" style={{ padding: 16 }}>
        <h3 className="heading-font" style={{ marginTop: 0 }}>
          Immutable Invoices Ledger
        </h3>
        <div className="table-scroll">
          <table className="credo-table">
            <thead>
              <tr>
                <th>Sel</th>
                <th>Invoice No</th>
                <th>Order No</th>
                <th>Customer</th>
                <th>Total</th>
                <th>Print Status</th>
                <th>Email Status</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => {
                const latestPrint = inv.printJobs?.[0];
                const latestEmail = inv.emailLogs?.[0];
                return (
                  <tr key={inv.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(inv.id)}
                        onChange={() => toggleSelect(inv.id)}
                      />
                    </td>
                    <td className="mono-font" style={{ fontWeight: 700 }}>
                      {inv.invoiceNumber}
                      <div style={{ fontSize: 11, color: '#969696' }}>
                        {new Date(inv.invoiceDate).toLocaleDateString('en-IN')}
                      </div>
                    </td>
                    <td className="mono-font">{inv.order?.orderNumber}</td>
                    <td>
                      {inv.order?.user?.fullName}
                      <div style={{ fontSize: 11, color: '#969696' }}>{inv.order?.user?.email}</div>
                    </td>
                    <td className="mono-font" style={{ fontWeight: 700 }}>
                      {formatINR(inv.totalAmount, inv.currency)}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          latestPrint?.status === 'PRINTED'
                            ? 'badge-success'
                            : latestPrint?.status === 'FAILED' || latestPrint?.status === 'PRINTER_UNAVAILABLE'
                            ? 'badge-warning'
                            : ''
                        }`}
                      >
                        {latestPrint?.status || 'QUEUED'}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          latestEmail?.status === 'SENT'
                            ? 'badge-success'
                            : latestEmail?.status === 'FAILED'
                            ? 'badge-danger'
                            : 'badge-warning'
                        }`}
                        title={latestEmail?.errorMessage || ''}
                      >
                        {latestEmail?.status || 'NOT_SENT'}
                      </span>
                    </td>
                    <td>
                      <span className="badge badge-chrome">{inv.status}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          className="btn-outline btn-sm"
                          onClick={async () => {
                            const res = await api.get(`/invoices/${inv.id}`);
                            setViewInvoice(res.data.invoice);
                          }}
                        >
                          <Eye size={12} /> Preview
                        </button>
                        <button
                          className="btn-outline btn-sm"
                          onClick={() =>
                            downloadProtectedPdf(
                              `/invoices/${inv.id}/pdf?format=A4`,
                              `${inv.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`
                            )
                          }
                        >
                          <Download size={12} /> A4
                        </button>
                        <button
                          className="btn-outline btn-sm"
                          onClick={() => openPrintPdfWindow(`/invoices/${inv.id}/pdf?format=A4&inline=true`)}
                        >
                          <Printer size={12} /> Print
                        </button>
                        <button className="btn-outline btn-sm" onClick={() => handleResendEmail(inv.id)}>
                          <Mail size={12} /> Resend
                        </button>
                        <button className="btn-outline btn-sm" onClick={() => handleIssueCreditNote(inv)}>
                          <FileMinus size={12} /> Credit Note
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Credit Notes Section */}
      {creditNotes.length > 0 && (
        <div className="credo-card" style={{ padding: 16 }}>
          <h3 className="heading-font" style={{ marginTop: 0 }}>
            Credit Notes &amp; Refund Documents
          </h3>
          <div className="table-scroll">
            <table className="credo-table">
              <thead>
                <tr>
                  <th>Credit Note No</th>
                  <th>Original Invoice</th>
                  <th>Customer</th>
                  <th>Reason</th>
                  <th>Refund Amount</th>
                  <th>PDF</th>
                </tr>
              </thead>
              <tbody>
                {creditNotes.map((cn) => (
                  <tr key={cn.id}>
                    <td className="mono-font" style={{ fontWeight: 700 }}>{cn.creditNoteNumber}</td>
                    <td className="mono-font">{cn.invoice?.invoiceNumber}</td>
                    <td>{cn.invoice?.order?.user?.fullName}</td>
                    <td>{cn.reason}</td>
                    <td className="mono-font">{formatINR(cn.refundAmount)}</td>
                    <td>
                      <button
                        className="btn-outline btn-sm"
                        onClick={() =>
                          downloadProtectedPdf(
                            `/invoices/credit-notes/${cn.id}/pdf`,
                            `${cn.creditNoteNumber}.pdf`
                          )
                        }
                      >
                        <Download size={12} /> Download
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <InvoiceViewerModal invoice={viewInvoice} onClose={() => setViewInvoice(null)} />
    </div>
  );
}

export function AdminPackagingPrintPanel({ onRefreshAnalytics }) {
  const { showToast } = useToast();
  const [jobs, setJobs] = useState([]);
  const [mandatory, setMandatory] = useState(true);

  const loadJobs = useCallback(async () => {
    try {
      const res = await api.get('/admin/fulfillment');
      setJobs(res.data.jobs || []);
      setMandatory(res.data.mandatoryInvoiceInParcel);
    } catch {
      showToast('Failed to load fulfillment queue', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const toggleChecklist = async (job, field) => {
    try {
      await api.put(`/admin/fulfillment/${job.id}/checklist`, {
        [field]: !job[field],
      });
      loadJobs();
      onRefreshAnalytics?.();
    } catch (err) {
      showToast(err.response?.data?.error || 'Checklist update blocked', 'error');
    }
  };

  const handleDispatchLocalPrinter = async (printJobId) => {
    try {
      const res = await api.post(`/admin/print-jobs/${printJobId}/dispatch`);
      const pj = res.data.printJob;
      if (pj.status === 'PRINTED') {
        showToast('Sent to local printer!', 'success');
      } else {
        showToast(pj.errorMessage || `Printer status: ${pj.status}`, 'info');
      }
      loadJobs();
    } catch (err) {
      showToast(err.response?.data?.error || 'Printer dispatch failed', 'error');
    }
  };

  const handleConfirmPrinted = async (printJobId) => {
    try {
      await api.post(`/admin/print-jobs/${printJobId}/confirm-printed`, {
        printerName: 'Browser Print Confirmed',
      });
      showToast('Physical invoice print confirmed', 'success');
      loadJobs();
      onRefreshAnalytics?.();
    } catch (err) {
      showToast(err.response?.data?.error || 'Failed to confirm print', 'error');
    }
  };

  const markShipped = async (orderId) => {
    const courierName = window.prompt('Courier / Carrier Name:', 'Delhivery');
    if (courierName === null) return;
    const trackingNumber = window.prompt('Tracking / AWB Number:');
    if (!trackingNumber) return;
    try {
      await api.put(`/admin/orders/${orderId}/status`, {
        status: 'SHIPPED',
        courierName,
        trackingNumber,
      });
      showToast('Order marked SHIPPED', 'success');
      loadJobs();
      onRefreshAnalytics?.();
    } catch (err) {
      showToast(err.response?.data?.error || 'Cannot mark shipped yet', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="credo-surface" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <strong className="heading-font">Admin → Orders → Invoice &amp; Packaging Queue</strong>
          <div style={{ fontSize: 12, color: '#A0A0A0', marginTop: 4 }}>
            Mandatory physical invoice inside parcel:{' '}
            <strong style={{ color: mandatory ? '#4ADE80' : '#FBBF24' }}>
              {mandatory ? 'ENFORCED (blocks SHIPPED until printed & inserted)' : 'OPTIONAL'}
            </strong>
          </div>
        </div>
        <button onClick={loadJobs} className="btn-outline btn-sm">
          <RefreshCw size={13} /> Refresh Queue
        </button>
      </div>

      {jobs.length === 0 ? (
        <div className="credo-card" style={{ padding: 36, textAlign: 'center', color: '#A0A0A0' }}>
          No fulfillment jobs in the queue yet. Orders enter this queue automatically when an invoice is issued.
        </div>
      ) : (
        jobs.map((job) => {
          const printJob = job.invoice?.printJobs?.[0];
          const checklistItems = [
            { field: 'checklistProductsPicked', label: 'Products picked' },
            { field: 'checklistSizesVerified', label: 'Sizes & colours verified' },
            { field: 'checklistQuantitiesVerified', label: 'Quantities verified' },
            { field: 'checklistInvoiceGenerated', label: 'Invoice generated', locked: true },
            { field: 'checklistInvoicePrinted', label: 'Invoice printed' },
            { field: 'checklistInvoiceInserted', label: 'Invoice inserted into parcel' },
            { field: 'checklistPackageSealed', label: 'Package sealed' },
            { field: 'checklistShippingLabel', label: 'Shipping label attached' },
          ];

          return (
            <div key={job.id} className="credo-card" style={{ padding: 20 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                  borderBottom: '1px solid rgba(192,192,192,0.14)',
                  paddingBottom: 14,
                  marginBottom: 14,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span className="mono-font" style={{ fontWeight: 700, fontSize: 15 }}>
                      {job.order?.orderNumber}
                    </span>
                    <span className="badge badge-chrome">{job.invoice?.invoiceNumber}</span>
                    <span className="badge">{job.status}</span>
                    <span className="badge badge-info">Order: {job.order?.status}</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#A0A0A0', marginTop: 6 }}>
                    Customer: {job.order?.user?.fullName} ({job.order?.user?.email}) · Payment:{' '}
                    {job.order?.paymentMethod} ({job.order?.paymentStatus})
                  </div>
                  <div style={{ fontSize: 12, color: '#D4D4D4', marginTop: 4 }}>
                    Items:{' '}
                    {(job.order?.items || [])
                      .map((it) => `${it.productName} [${it.size}/${it.color}] ×${it.quantity}`)
                      .join(', ')}
                  </div>
                </div>

                {/* Print & Packing Slip Actions */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' }}>
                  {job.invoice && (
                    <>
                      <button
                        className="btn-chrome btn-sm"
                        onClick={() =>
                          openPrintPdfWindow(`/invoices/${job.invoice.id}/pdf?format=A4&inline=true`)
                        }
                      >
                        <Printer size={13} /> Print A4 Invoice
                      </button>
                      <button
                        className="btn-outline btn-sm"
                        onClick={() =>
                          openPrintPdfWindow(`/invoices/${job.invoice.id}/pdf?format=A5&inline=true`)
                        }
                      >
                        <Printer size={13} /> Print A5
                      </button>
                    </>
                  )}
                  {job.packingSlip && (
                    <button
                      className="btn-outline btn-sm"
                      onClick={() =>
                        openPrintPdfWindow(`/admin/packing-slips/${job.packingSlip.id}/pdf`)
                      }
                    >
                      Packing Slip PDF
                    </button>
                  )}
                  {printJob && printJob.status !== 'PRINTED' && (
                    <>
                      <button
                        className="btn-outline btn-sm"
                        onClick={() => handleConfirmPrinted(printJob.id)}
                      >
                        Confirm Printed
                      </button>
                      <button
                        className="btn-outline btn-sm"
                        onClick={() => handleDispatchLocalPrinter(printJob.id)}
                      >
                        Local Printer
                      </button>
                    </>
                  )}
                  {job.order?.status !== 'SHIPPED' && job.order?.status !== 'DELIVERED' && (
                    <button
                      className="btn-chrome btn-sm"
                      onClick={() => markShipped(job.orderId)}
                    >
                      <PackageCheck size={13} /> Mark Shipped
                    </button>
                  )}
                </div>
              </div>

              {/* 8-Point Packing Checklist */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 10,
                }}
              >
                {checklistItems.map((ci) => {
                  const checked = Boolean(job[ci.field]);
                  return (
                    <button
                      key={ci.field}
                      type="button"
                      disabled={ci.locked}
                      onClick={() => !ci.locked && toggleChecklist(job, ci.field)}
                      className="credo-surface"
                      style={{
                        padding: '10px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 9,
                        cursor: ci.locked ? 'default' : 'pointer',
                        borderColor: checked ? 'rgba(74, 222, 128, 0.45)' : 'rgba(192,192,192,0.16)',
                        color: checked ? '#4ADE80' : '#D4D4D4',
                        textAlign: 'left',
                        fontSize: 12,
                      }}
                    >
                      {checked ? <CheckSquare size={15} /> : <Square size={15} />}
                      <span>{ci.label}</span>
                    </button>
                  );
                })}
              </div>

              {printJob && (
                <div style={{ marginTop: 12, fontSize: 11, color: '#969696' }}>
                  Print Queue Status: <strong>{printJob.status}</strong>
                  {printJob.errorMessage && ` — ${printJob.errorMessage}`}
                  {job.invoicePrintedAt &&
                    ` · Printed by ${job.invoicePrintedConfirmedBy} at ${new Date(
                      job.invoicePrintedAt
                    ).toLocaleString('en-IN')}`}
                  {job.invoiceInsertedAt &&
                    ` · Inserted into parcel by ${job.invoiceInsertedConfirmedBy}`}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

function StatCard({ label, value, ok, warn, danger }) {
  const color = danger ? '#F87171' : warn ? '#FBBF24' : ok ? '#4ADE80' : '#FFFFFF';
  return (
    <div className="credo-surface" style={{ padding: 14 }}>
      <div style={{ fontSize: 11, color: '#969696', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
        {label}
      </div>
      <div className="mono-font" style={{ fontSize: 22, fontWeight: 700, color, marginTop: 6 }}>
        {value}
      </div>
    </div>
  );
}
