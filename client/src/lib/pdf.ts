import { jsPDF } from 'jspdf';
import type { OrderInfo, RestaurantInfo } from '../types';
import { formatDateTime, formatPdfINR } from './format';

/**
 * Generates and downloads a crisp GST Tax Invoice / Digital Payment Receipt PDF
 * directly in the browser for both Customer Panel and Admin / Billing Panel.
 */
export function downloadInvoicePdf(order: OrderInfo, restaurant: RestaurantInfo | null) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 48;
  let y = 52;

  // Header brand bar
  doc.setFillColor(20, 47, 38); // deep emerald
  doc.rect(0, 0, pageWidth, 102, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(restaurant?.name || 'TableFlow Restaurant', margin, 46);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  if (restaurant?.address) {
    doc.text(restaurant.address, margin, 66);
  }
  const subLine = [
    restaurant?.phone ? `Tel: ${restaurant.phone}` : '',
    restaurant?.gstNumber ? `GSTIN: ${restaurant.gstNumber}` : '',
  ]
    .filter(Boolean)
    .join('   |   ');
  if (subLine) doc.text(subLine, margin, 82);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(
    order.paymentStatus === 'PAID' ? 'TAX INVOICE / RECEIPT' : 'PROFORMA BILL',
    pageWidth - margin,
    48,
    { align: 'right' },
  );
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(order.invoiceNumber || order.orderCode, pageWidth - margin, 66, {
    align: 'right',
  });

  y = 132;
  doc.setTextColor(25, 35, 30);

  // Order metadata box
  doc.setFillColor(250, 247, 242);
  doc.roundedRect(margin, y - 16, pageWidth - margin * 2, 74, 8, 8, 'F');
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(`Order ID: ${order.orderCode}`, margin + 16, y + 6);
  doc.text(`Table Number: Table ${order.tableNumber}`, margin + 16, y + 26);
  doc.text(`Payment Mode: ${order.paymentMode === 'PAY_NOW' ? 'Pay Before Eating' : 'Pay After Eating'}`, margin + 16, y + 46);

  doc.text(`Date: ${formatDateTime(order.createdAt)}`, pageWidth - margin - 16, y + 6, {
    align: 'right',
  });
  doc.text(
    `Status: ${order.paymentStatus === 'PAID' ? 'PAYMENT SUCCESSFUL' : order.paymentStatus}`,
    pageWidth - margin - 16,
    y + 26,
    { align: 'right' },
  );
  if (order.transactionId) {
    doc.setFont('helvetica', 'normal');
    doc.text(`Txn ID: ${order.transactionId}`, pageWidth - margin - 16, y + 46, {
      align: 'right',
    });
  }

  y += 90;

  // Table header
  doc.setFillColor(223, 237, 231);
  doc.rect(margin, y - 14, pageWidth - margin * 2, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('ITEM', margin + 10, y + 2);
  doc.text('QTY', pageWidth - margin - 170, y + 2, { align: 'right' });
  doc.text('RATE', pageWidth - margin - 95, y + 2, { align: 'right' });
  doc.text('AMOUNT', pageWidth - margin - 10, y + 2, { align: 'right' });

  y += 26;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);

  for (const item of order.items) {
    doc.text(item.name, margin + 10, y);
    doc.text(String(item.qty), pageWidth - margin - 170, y, { align: 'right' });
    doc.text(formatPdfINR(item.pricePaise), pageWidth - margin - 95, y, { align: 'right' });
    doc.text(formatPdfINR(item.lineTotalPaise), pageWidth - margin - 10, y, {
      align: 'right',
    });
    y += 18;
    if (item.notes) {
      doc.setFontSize(8.5);
      doc.setTextColor(120, 80, 60);
      doc.text(`Note: ${item.notes}`, margin + 18, y - 4);
      doc.setTextColor(25, 35, 30);
      doc.setFontSize(10);
      y += 12;
    }
    doc.setDrawColor(230, 230, 225);
    doc.line(margin, y - 8, pageWidth - margin, y - 8);
  }

  y += 14;
  const labelX = pageWidth - margin - 140;
  const valX = pageWidth - margin - 10;

  const addTotalRow = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 13 : 10);
    doc.text(label, labelX, y, { align: 'right' });
    doc.text(value, valX, y, { align: 'right' });
    y += bold ? 22 : 18;
  };

  addTotalRow('Subtotal', formatPdfINR(order.pricing.subtotalPaise));
  if (order.pricing.discountPaise > 0) {
    addTotalRow('Discount', `-${formatPdfINR(order.pricing.discountPaise)}`);
  }
  addTotalRow(
    `CGST (${order.pricing.cgstPercent}%)`,
    formatPdfINR(order.pricing.cgstPaise),
  );
  addTotalRow(
    `SGST (${order.pricing.sgstPercent}%)`,
    formatPdfINR(order.pricing.sgstPaise),
  );
  if (order.pricing.serviceChargePaise > 0) {
    addTotalRow(
      `Service Charge (${order.pricing.serviceChargePercent}%)`,
      formatPdfINR(order.pricing.serviceChargePaise),
    );
  }

  doc.setDrawColor(20, 47, 38);
  doc.setLineWidth(1.2);
  doc.line(labelX - 90, y - 10, pageWidth - margin, y - 10);
  y += 6;
  addTotalRow('Grand Total', formatPdfINR(order.pricing.totalPaise), true);

  if (order.paymentStatus === 'PAID') {
    y += 10;
    doc.setFillColor(220, 252, 231);
    doc.roundedRect(margin, y, pageWidth - margin * 2, 48, 8, 8, 'F');
    doc.setTextColor(22, 101, 52);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('PAYMENT SUCCESSFUL — VERIFIED DIGITAL RECEIPT', margin + 16, y + 20);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `Method: ${order.paymentMethod || 'UPI'}   |   Paid On: ${formatDateTime(order.paidAt || order.updatedAt)}${order.transactionId ? `   |   Txn: ${order.transactionId}` : ''}`,
      margin + 16,
      y + 36,
    );
  }

  // Footer
  doc.setTextColor(120, 120, 120);
  doc.setFontSize(9);
  doc.text(
    'Thank you for dining with us! Paperless digital invoice generated by TableFlow.',
    pageWidth / 2,
    doc.internal.pageSize.getHeight() - 36,
    { align: 'center' },
  );

  const fileName = `${order.invoiceNumber || order.orderCode}-invoice.pdf`;
  doc.save(fileName);
}
