import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as settingsService from '../services/settings.service';
import type { InvoiceWithItems } from '../services/billing.service';
import { MONTH_NAMES, formatDate, formatDateTime } from './date';
import { formatINR } from './currency';

async function getShopHeader() {
  const settings = await settingsService.getSettings();

  return {
    shopName: settings?.shop_name || 'Milk Delivery',
    address: settings?.address || '',
    phone: settings?.phone || '',
  };
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function generateInvoicePdf(invoice: InvoiceWithItems): Promise<void> {
  const shop = await getShopHeader();
  const periodLabel = `${MONTH_NAMES[invoice.month - 1]} ${invoice.year}`;

  const rows = invoice.items
    .map(
      (item) => `
        <tr>
          <td>${formatDate(item.date)}</td>
          <td>${escapeHtml(`${item.milk_pack.brand_name} ${item.milk_pack.pack_name}`)}</td>
          <td>${item.quantity}</td>
          <td>${formatINR(item.unit_price)}</td>
          <td>${formatINR(item.amount)}</td>
          <td style="text-transform:capitalize;">${item.type}</td>
        </tr>`
    )
    .join('');

  const html = `
    <html>
      <head><meta charset="utf-8" /></head>
      <body style="font-family: -apple-system, Roboto, sans-serif; padding: 24px; color:#1A1C1B;">
        <h1 style="margin-bottom:0;">${escapeHtml(shop.shopName)}</h1>
        <p style="margin-top:4px;color:#5F6B67;">
          ${escapeHtml(shop.address)}${shop.phone ? ' · ' + escapeHtml(shop.phone) : ''}
        </p>
        <hr />
        <h2>Invoice ${escapeHtml(invoice.invoice_number)}</h2>
        <p>Customer: <strong>${escapeHtml(invoice.customer.name)}</strong> (${escapeHtml(invoice.customer.mobile)})</p>
        <p>Period: ${periodLabel}</p>
        <p>Status: <strong style="text-transform:capitalize;">${invoice.status.replace('_', ' ')}</strong></p>

        <table width="100%" cellpadding="6" style="border-collapse:collapse;margin-top:16px;" border="1">
          <thead>
            <tr style="background:#F5F7F6;">
              <th align="left">Date</th>
              <th align="left">Milk Pack</th>
              <th align="left">Qty</th>
              <th align="left">Price</th>
              <th align="left">Amount</th>
              <th align="left">Type</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>

        <table width="100%" style="margin-top:16px;">
          <tr><td>Regular Milk</td><td align="right">${formatINR(invoice.regular_amount)}</td></tr>
          <tr><td>Extra Milk</td><td align="right">${formatINR(invoice.extra_amount)}</td></tr>
          <tr><td>Cancelled (deduction)</td><td align="right">-${formatINR(invoice.cancelled_amount)}</td></tr>
          <tr><td>Current Month Bill</td><td align="right">${formatINR(
            invoice.regular_amount + invoice.extra_amount - invoice.cancelled_amount
          )}</td></tr>
          <tr><td>Previous Outstanding</td><td align="right">${formatINR(invoice.previous_outstanding)}</td></tr>
          <tr style="font-size:1.2em;">
            <td><strong>GRAND TOTAL</strong></td>
            <td align="right"><strong>${formatINR(invoice.grand_total)}</strong></td>
          </tr>
        </table>
      </body>
    </html>`;

  const { uri } = await Print.printToFileAsync({ html });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Invoice ${invoice.invoice_number}`,
    });
  }
}

/**
 * Generic tabular report PDF: shop header, title + subtitle (typically the
 * date/month range the report covers), a data table, an optional bold
 * totals row, and a generated-at timestamp footer.
 */
export async function generatePDF(
  title: string,
  headers: string[],
  rows: (string | number)[][],
  totals?: (string | number)[],
  subtitle?: string
): Promise<void> {
  const shop = await getShopHeader();

  const headerCells = headers.map((header) => `<th align="left">${escapeHtml(header)}</th>`).join('');
  const bodyRows = rows
    .map(
      (row) =>
        `<tr>${row.map((cell) => `<td>${escapeHtml(String(cell))}</td>`).join('')}</tr>`
    )
    .join('');
  const totalsRow = totals
    ? `<tr style="font-weight:bold;background:#F5F7F6;">${totals
        .map((cell) => `<td>${escapeHtml(String(cell))}</td>`)
        .join('')}</tr>`
    : '';

  const html = `
    <html>
      <head><meta charset="utf-8" /></head>
      <body style="font-family: -apple-system, Roboto, sans-serif; padding: 24px; color:#1A1C1B;">
        <h1 style="margin-bottom:0;">${escapeHtml(shop.shopName)}</h1>
        <p style="margin-top:4px;color:#5F6B67;">
          ${escapeHtml(shop.address)}${shop.phone ? ' · ' + escapeHtml(shop.phone) : ''}
        </p>
        <hr />
        <h2>${escapeHtml(title)}</h2>
        ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}

        <table width="100%" cellpadding="6" style="border-collapse:collapse;margin-top:16px;" border="1">
          <thead><tr style="background:#F5F7F6;">${headerCells}</tr></thead>
          <tbody>${bodyRows}${totalsRow}</tbody>
        </table>

        <p style="margin-top:24px;color:#5F6B67;font-size:0.85em;">
          Generated on ${escapeHtml(formatDateTime(new Date()))}
        </p>
      </body>
    </html>`;

  const { uri } = await Print.printToFileAsync({ html });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title });
  }
}
