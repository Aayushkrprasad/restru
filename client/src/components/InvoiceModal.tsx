import { X, Download, Printer, CheckCircle2 } from 'lucide-react';
import type { OrderInfo, RestaurantInfo } from '../types';
import { formatDateTime, formatINR } from '../lib/format';
import { downloadInvoicePdf } from '../lib/pdf';
import { PaymentStatusBadge } from './StatusBadge';

export function InvoiceModal({
  order,
  restaurant,
  onClose,
}: {
  order: OrderInfo;
  restaurant: RestaurantInfo | null;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 text-brand-950 shadow-2xl dark:bg-[#141f1b] dark:text-white">
        <div className="no-print mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">
            {order.paymentStatus === 'PAID' ? 'Digital Receipt / Invoice' : 'Itemized Bill'}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-brand-900/10 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-xl border border-dashed border-brand-900/20 bg-ivory/60 p-5 dark:border-white/20 dark:bg-[#0e1714]">
          <div className="border-b border-brand-900/10 pb-3 text-center dark:border-white/10">
            <h3 className="font-display text-xl font-semibold">
              {restaurant?.name || 'TableFlow Restaurant'}
            </h3>
            {restaurant?.address && (
              <p className="mt-0.5 text-xs text-brand-900/60 dark:text-white/55">
                {restaurant.address}
              </p>
            )}
            {restaurant?.gstNumber && (
              <p className="mt-1 text-[11px] font-semibold tracking-wide text-brand-900/70 dark:text-white/60">
                GSTIN: {restaurant.gstNumber}
              </p>
            )}
          </div>

          <div className="my-3 grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-brand-900/55 dark:text-white/50">Order ID</span>
              <p className="font-bold">{order.orderCode}</p>
            </div>
            <div className="text-right">
              <span className="text-brand-900/55 dark:text-white/50">Table</span>
              <p className="font-bold">Table {order.tableNumber}</p>
            </div>
            <div>
              <span className="text-brand-900/55 dark:text-white/50">Invoice No.</span>
              <p className="font-semibold">{order.invoiceNumber || 'Proforma'}</p>
            </div>
            <div className="text-right">
              <span className="text-brand-900/55 dark:text-white/50">Date</span>
              <p className="font-semibold">{formatDateTime(order.createdAt)}</p>
            </div>
          </div>

          <div className="border-y border-brand-900/10 py-3 dark:border-white/10">
            <div className="mb-2 flex text-[11px] font-bold uppercase tracking-wide text-brand-900/50 dark:text-white/45">
              <span className="flex-1">Item</span>
              <span className="w-10 text-center">Qty</span>
              <span className="w-20 text-right">Amount</span>
            </div>
            <div className="space-y-1.5 text-sm">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex items-start">
                  <span className="flex-1 pr-2 font-medium">{item.name}</span>
                  <span className="w-10 text-center text-brand-900/70 dark:text-white/65">
                    {item.qty}
                  </span>
                  <span className="w-20 text-right font-semibold">
                    {formatINR(item.lineTotalPaise)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-brand-900/65 dark:text-white/60">Subtotal</span>
              <span className="font-medium">{formatINR(order.pricing.subtotalPaise)}</span>
            </div>
            {order.pricing.discountPaise > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Discount</span>
                <span>-{formatINR(order.pricing.discountPaise)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-brand-900/65 dark:text-white/60">
                CGST ({order.pricing.cgstPercent}%)
              </span>
              <span>{formatINR(order.pricing.cgstPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-brand-900/65 dark:text-white/60">
                SGST ({order.pricing.sgstPercent}%)
              </span>
              <span>{formatINR(order.pricing.sgstPaise)}</span>
            </div>
            {order.pricing.serviceChargePaise > 0 && (
              <div className="flex justify-between">
                <span className="text-brand-900/65 dark:text-white/60">
                  Service Charge ({order.pricing.serviceChargePercent}%)
                </span>
                <span>{formatINR(order.pricing.serviceChargePaise)}</span>
              </div>
            )}
            <div className="mt-2 flex items-center justify-between border-t border-brand-900/15 pt-2.5 text-base font-bold dark:border-white/15">
              <span>Grand Total</span>
              <span>{formatINR(order.pricing.totalPaise)}</span>
            </div>
          </div>

          <div className="mt-4 space-y-1.5 rounded-lg bg-white p-3 dark:bg-white/5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {order.paymentStatus === 'PAID' && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                )}
                <span>
                  {order.paymentStatus === 'PAID'
                    ? `Paid via ${order.paymentMethod || 'Online'}`
                    : order.paymentMode === 'PAY_NOW'
                      ? 'Pay Before Eating'
                      : 'Pay After Eating'}
                </span>
              </div>
              <PaymentStatusBadge status={order.paymentStatus} />
            </div>
            {order.transactionId && (
              <p className="text-[11px] font-mono text-brand-900/65 dark:text-white/60">
                Txn ID: {order.transactionId}
              </p>
            )}
          </div>
        </div>

        <div className="no-print mt-4 flex gap-2">
          <button
            onClick={() => downloadInvoicePdf(order, restaurant)}
            className="btn-accent flex-1"
          >
            <Download className="h-4 w-4" />
            Download PDF
          </button>
          <button onClick={() => window.print()} className="btn-secondary px-3" title="Print">
            <Printer className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
