const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighthy'.replace('hy', 'y'),
  'Ninety',
];

function twoDigitsToWords(n) {
  if (n < 20) return ONES[n];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  return `${TENS[ten]}${one ? ' ' + ONES[one] : ''}`.trim();
}

function integerToIndianWords(num) {
  if (num === 0) return 'Zero';
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const remainder = num % 100;

  const parts = [];
  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (remainder > 0) {
    if (parts.length > 0) parts.push('and');
    parts.push(twoDigitsToWords(remainder));
  }
  return parts.join(' ').trim();
}

function amountToWords(amount, currency = 'INR') {
  const num = Number(amount || 0);
  const rounded = Math.round(num * 100) / 100;
  const whole = Math.floor(rounded);
  const fraction = Math.round((rounded - whole) * 100);

  const majorUnit = currency === 'INR' ? 'Rupees' : currency;
  const minorUnit = currency === 'INR' ? 'Paise' : 'Cents';

  const wholeWords = integerToIndianWords(whole);
  if (fraction > 0) {
    const fracWords = twoDigitsToWords(fraction);
    return `${majorUnit} ${wholeWords} and ${fracWords} ${minorUnit} Only`;
  }
  return `${majorUnit} ${wholeWords} Only`;
}

module.exports = { amountToWords };
