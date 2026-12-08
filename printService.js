const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const prisma = require('../config/prisma');

async function dispatchToLocalPrinter(printJobId) {
  const job = await prisma.printJob.findUnique({
    where: { id: printJobId },
    include: { invoice: true, packingSlip: true },
  });
  if (!job) {
    throw Object.assign(new Error('Print job not found'), { statusCode: 404 });
  }

  let relPdf = null;
  if (job.documentType === 'INVOICE_A4') relPdf = job.invoice?.pdfPathA4;
  else if (job.documentType === 'INVOICE_A5') relPdf = job.invoice?.pdfPathA5;
  else if (job.documentType === 'PACKING_SLIP') relPdf = job.packingSlip?.pdfPath;

  const absPdf = relPdf ? path.join(__dirname, '..', relPdf.replace(/^\//, '')) : null;
  if (!absPdf || !fs.existsSync(absPdf)) {
    return prisma.printJob.update({
      where: { id: job.id },
      data: {
        status: 'FAILED',
        attempts: { increment: 1 },
        errorMessage: 'Document PDF file not found on disk.',
      },
    });
  }

  const printerCmd = process.env.LOCAL_PRINTER_COMMAND;
  if (!printerCmd || !printerCmd.trim()) {
    return prisma.printJob.update({
      where: { id: job.id },
      data: {
        status: 'PRINTER_UNAVAILABLE',
        attempts: { increment: 1 },
        errorMessage:
          'No automated local printer spooler configured (LOCAL_PRINTER_COMMAND). Use Browser Print in Admin -> Invoice & Packaging and confirm physical print.',
      },
    });
  }

  return new Promise((resolve) => {
    execFile(printerCmd.trim(), [absPdf], { timeout: 15000 }, async (err) => {
      if (err) {
        const updated = await prisma.printJob.update({
          where: { id: job.id },
          data: {
            status: 'PRINTER_UNAVAILABLE',
            attempts: { increment: 1 },
            errorMessage: `Printer spooler error: ${err.message}`,
          },
        });
        return resolve(updated);
      }
      const updated = await prisma.printJob.update({
        where: { id: job.id },
        data: {
          status: 'PRINTED',
          attempts: { increment: 1 },
          printerName: printerCmd.trim(),
          printedAt: new Date(),
          errorMessage: null,
        },
      });
      resolve(updated);
    });
  });
}

async function markPrintJobPrinted({ printJobId, staffName, printerName = 'Browser Print' }) {
  const job = await prisma.printJob.findUnique({ where: { id: printJobId } });
  if (!job) {
    throw Object.assign(new Error('Print job not found'), { statusCode: 404 });
  }

  return prisma.$transaction(async (tx) => {
    const updatedJob = await tx.printJob.update({
      where: { id: printJobId },
      data: {
        status: 'PRINTED',
        attempts: { increment: 1 },
        printerName,
        printedBy: staffName,
        printedAt: new Date(),
        errorMessage: null,
      },
    });

    if (job.invoiceId) {
      await tx.fulfillmentJob.updateMany({
        where: { invoiceId: job.invoiceId },
        data: {
          checklistInvoicePrinted: true,
          invoicePrintedConfirmedBy: staffName,
          invoicePrintedAt: new Date(),
          status: 'PRINTED',
        },
      });
    }

    return updatedJob;
  });
}

module.exports = {
  dispatchToLocalPrinter,
  markPrintJobPrinted,
};
