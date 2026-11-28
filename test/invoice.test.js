const assert = require('node:assert/strict');
const test = require('node:test');
const invoice = require('../lib/invoice');

function order1002() {
  return {
    id: 1002,
    coupon: 'SAVE10',
    items: [{ sku: 'RICE', name: 'Rice', hsn: '1006', qty: 2, price: 510 }],
    total: 963.90,
  };
}

test('an uncouponed 18% item includes GST and splits it into CGST and SGST', () => {
  const result = invoice.computeInvoiceFigures({
    items: [{ name: 'Tea', hsn: '0902', qty: 1, price: 100 }],
  });
  assert.equal(result.total, 118);
  assert.equal(result.cgst, 9);
  assert.equal(result.sgst, 9);
});

test('order #1002 prints the amount billed with post-discount 5% GST', () => {
  const order = order1002();
  const result = invoice.computeInvoiceFigures(order);
  assert.equal(result.subtotal, 1020);
  assert.equal(result.discount, 102);
  assert.equal(result.tax, 45.90);
  assert.equal(result.total, order.total);
  assert.equal(result.rows[0].gstPercent, 5);
  assert.equal(result.rows[0].lineTax, 45.90);
  assert.doesNotMatch(invoice.render(order), /Accountant Reconciliation Notice/);
});

test('order #1004 honors the SAVE10 cap before calculating GST', () => {
  const result = invoice.computeInvoiceFigures({
    coupon: 'SAVE10',
    items: [{ name: 'Groundnut oil', hsn: '1508', qty: 4, price: 560 }],
  });
  assert.equal(result.discount, 150);
  assert.equal(result.tax, 104.50);
  assert.equal(result.total, 2194.50);
});

test('mixed HSN rates and an explicit zero rate appear on the printed invoice', () => {
  const order = {
    id: 2000,
    total: 317,
    items: [
      { name: 'Rice', hsn: '1006', qty: 1, price: 100 },
      { name: 'Ghee', hsn: '0405', qty: 1, price: 100 },
      { name: 'Exempt item', hsn: '0902', gstRate: 0, qty: 1, price: 100 },
    ],
  };
  const result = invoice.computeInvoiceFigures(order);
  assert.equal(result.tax, 17);
  assert.equal(result.cgst, 8.5);
  assert.equal(result.sgst, 8.5);
  assert.deepEqual(result.rows.map((item) => [item.gstPercent, item.lineTax]), [
    [5, 5],
    [12, 12],
    [0, 0],
  ]);
  const html = invoice.render(order);
  assert.match(html, /Invoice Total<\/td><td class="r">₹317\.00/);
  assert.match(html, />12%<\/td>.*>₹12\.00<\/td>/);
});

test('the invoice still flags a genuine difference from the recorded ledger', () => {
  const order = order1002();
  order.total = 960;
  assert.match(invoice.render(order), /Accountant Reconciliation Notice:.*\+₹3\.90/);
});
