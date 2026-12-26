import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  History,
  CreditCard,
  Loader2,
  Receipt,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateTime, formatINR } from '../lib/format';
import { downloadInvoicePdf } from '../lib/pdf';
import { getSocket } from '../lib/socket';
import { CustomerStatusBadge, PaymentStatusBadge } from '../components/StatusBadge';
import type { OrderInfo, PaymentInfo, RestaurantInfo, TableInfo } from '../types';

export function CustomerHistoryPage() {
  const { qrToken } = useParams<{ qrToken: string }>();
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'ORDERS' | 'PAYMENTS'>('ORDERS');
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [table, setTable] = useState<TableInfo | null>(null);
  const [orders, setOrders] = useState<OrderInfo[]>([]);
  const [payments, setPayments] = useState<PaymentInfo[]>([]);

  const loadHistory = useCallback(async () => {
    if (!qrToken) return;
    try {
      const res = await apiFetch<{
        restaurant: RestaurantInfo;
        table: TableInfo;
        orders: OrderInfo[];
        payments: PaymentInfo[];
      }>(`/api/public/tables/${qrToken}/history`, { auth: false });
      setRestaurant(res.restaurant);
      setTable(res.table);
      setOrders(res.orders);
      setPayments(res.payments);
    } finally {
      setLoading(false);
    }
  }, [qrToken]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!qrToken) return;
    const socket = getSocket();
    socket.emit('join:table', qrToken);
    const refresh = () => loadHistory();
    socket.on('order:created', refresh);
    socket.on('order:updated', refresh);
    socket.on('payment:updated', refresh);
    return () => {
      socket.off('order:created', refresh);
      socket.off('order:updated', refresh);
      socket.off('payment:updated', refresh);
    };
  }, [qrToken, loadHistory]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory dark:bg-[#0c1411]">
        <Loader2 className="h-7 w-7 animate-spin text-saffron-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ivory pb-16 dark:bg-[#0c1411]">
      <header className="sticky top-0 z-30 border-b border-brand-900/10 bg-white/95 backdrop-blur-md dark:border-white/10 dark:bg-[#111b17]/95">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link
            to={`/t/${qrToken}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-800 hover:underline dark:text-saffron-300"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Menu
          </Link>
          <span className="rounded-full bg-brand-800 px-2.5 py-0.5 text-xs font-bold text-white dark:bg-saffron-500">
            Table {table?.tableNumber}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-6">
        <div className="mb-5">
          <h1 className="font-display text-2xl font-semibold sm:text-3xl">
            Order &amp; Payment History
          </h1>
          <p className="mt-1 text-xs text-brand-900/60 dark:text-white/55">
            {restaurant?.name} · Verified digital receipts &amp; PDF downloads
          </p>
        </div>

        <div className="mb-5 flex gap-1 rounded-xl bg-brand-900/5 p-1 dark:bg-white/5">
          <button
            onClick={() => setTab('ORDERS')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'ORDERS'
                ? 'bg-white text-brand-900 shadow-sm dark:bg-brand-700 dark:text-white'
                : 'text-brand-900/60 dark:text-white/60'
            }`}
          >
            <History className="h-4 w-4" /> Orders ({orders.length})
          </button>
          <button
            onClick={() => setTab('PAYMENTS')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'PAYMENTS'
                ? 'bg-white text-brand-900 shadow-sm dark:bg-brand-700 dark:text-white'
                : 'text-brand-900/60 dark:text-white/60'
            }`}
          >
            <CreditCard className="h-4 w-4" /> Payments ({payments.length})
          </button>
        </div>

        {tab === 'ORDERS' && (
          <div className="space-y-3">
            {orders.length === 0 ? (
              <div className="card py-14 text-center text-sm text-brand-900/55 dark:text-white/50">
                <Receipt className="mx-auto mb-2 h-8 w-8 opacity-40" />
                No orders yet at this table.
              </div>
            ) : (
              orders.map((order) => (
                <div key={order._id} className="card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-lg font-semibold">{order.orderCode}</p>
                      <p className="text-xs text-brand-900/55 dark:text-white/50">
                        {formatDateTime(order.createdAt)} ·{' '}
                        {order.paymentMode === 'PAY_NOW' ? 'Pay Now' : 'Pay After Eating'}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <CustomerStatusBadge
                        status={order.customerDisplayStatus || 'PENDING_APPROVAL'}
                      />
                      <span className="text-sm font-bold">
                        {formatINR(order.pricing.totalPaise)}
                      </span>
                    </div>
                  </div>

                  <p className="mt-2.5 text-xs text-brand-900/70 dark:text-white/65">
                    {order.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-brand-900/10 pt-3 dark:border-white/10">
                    <Link
                      to={`/orders/${order._id}?token=${order.accessToken}`}
                      className="btn-secondary flex-1 py-2 text-xs"
                    >
                      Track / Pay <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      onClick={() => downloadInvoicePdf(order, restaurant)}
                      className="btn-accent flex-1 py-2 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" /> PDF Receipt
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'PAYMENTS' && (
          <div className="space-y-3">
            {payments.length === 0 ? (
              <div className="card py-14 text-center text-sm text-brand-900/55 dark:text-white/50">
                <CreditCard className="mx-auto mb-2 h-8 w-8 opacity-40" />
                No payments recorded yet.
              </div>
            ) : (
              payments.map((p) => {
                const linkedOrder = orders.find((o) => o._id === p.orderId);
                return (
                  <div key={p._id} className="card p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          {p.status === 'SUCCEEDED' && (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          )}
                          <span className="font-bold">{p.orderCode}</span>
                          <span className="text-xs text-brand-900/55 dark:text-white/50">
                            · {p.method}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-brand-900/60 dark:text-white/55">
                          Txn: {p.gatewayPaymentId || p.receiptRef || p.gatewayOrderId}
                        </p>
                        <p className="mt-0.5 text-[11px] text-brand-900/50 dark:text-white/45">
                          {formatDateTime(p.verifiedAt || p.createdAt)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-base font-bold">{formatINR(p.amountPaise)}</span>
                        <PaymentStatusBadge
                          status={p.status === 'SUCCEEDED' ? 'PAID' : p.status === 'FAILED' ? 'FAILED' : 'PENDING'}
                        />
                      </div>
                    </div>
                    {linkedOrder && (
                      <button
                        onClick={() => downloadInvoicePdf(linkedOrder, restaurant)}
                        className="btn-secondary mt-3 w-full py-2 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" /> Download PDF Receipt
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>
    </div>
  );
}
