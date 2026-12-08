async function getNextSequenceNumber(tx, { prefix, financialYear, padding = 4, sequenceType = 'INVOICE' }) {
  const cleanPrefix = String(prefix || 'CREDO').trim().toUpperCase();
  const cleanFY = String(financialYear || '2026-27').trim();

  // Atomic upsert+increment inside serializable/row-locked transaction
  const seq = await tx.invoiceSequence.upsert({
    where: {
      prefix_financialYear_sequenceType: {
        prefix: cleanPrefix,
        financialYear: cleanFY,
        sequenceType,
      },
    },
    create: {
      prefix: cleanPrefix,
      financialYear: cleanFY,
      sequenceType,
      lastNumber: 1,
    },
    update: {
      lastNumber: { increment: 1 },
    },
  });

  const padded = String(seq.lastNumber).padStart(Number(padding) || 4, '0');
  return `${cleanPrefix}/${cleanFY}/${padded}`;
}

module.exports = { getNextSequenceNumber };
