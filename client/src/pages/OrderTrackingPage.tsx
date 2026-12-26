import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Receipt,
  Loader2,
  XCircle,
  AlertTriangle,
  Wifi,
  History,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDateTime, formatINR } from '../lib/format';
import { downloadInvoicePdf } from '../lib/pdf';
import { getSocket } from '../lib/socket';
import { useToast } from '../context/ToastContext';
import { CustomerStatusBadge } from '../components/StatusBadge';
import { InvoiceModal } from '../components/InvoiceModal';
import { PaymentModal } from '../components/PaymentModal';
import { DietaryBadge } from '../components/DietaryBadge';
import type { CustomerDisplayStatus, OrderInfo, RestaurantInfo } from '../types';

const CUSTOMER_STEPS: Array<{ id: CustomerDisplayStatus; label: string }> = [
  { id: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { id: 'APPROVED_PROCESSING', label: 'Approved / Processing' },
  { id: 'SERVED', label: 'Served' },
  { id: 'COMPLETED', label: 'Completed' },
];

export function OrderTrackingPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const [searchParams] = useSearchParams();
  const accessToken = searchParams.get('token') || '';
  const { showToast } = useToast();

  const [order, setOrder] = useState<OrderInfo | null>(null);
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showInvoice, setShowInvoice] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const fetchOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await apiFetch<{ order: OrderInfo; restaurant: RestaurantInfo }>(
        `/api/public/orders/${orderId}?accessToken=${encodeURIComponent(accessToken)}`,
        { auth: false },
      );
      setOrder(res.order);
      setRestaurant(res.restaurant);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load order');
    } finally {
      setLoading(false);
    }
  }, [orderId, accessToken]);

  useEffect(() => {
    fetchOrder();
    const poll = setInterval(fetchOrder, 15000);
    return () => clearInterval(poll);
  }, [fetchOrder]);

  useEffect(() => {
    if (!orderId || !accessToken) return;
    const socket = getSocket();
    socket.emit('join:order', { orderId, accessToken });

    const onUpdate = (payload: { order?: OrderInfo }) => {
      if (payload.order && payload.order._id === orderId) {
        setOrder(payload.order);
      }
    };
    socket.on('order:updated', onUpdate);
    socket.on('payment:updated', onUpdate);
    return () => {
      socket.off('order:updated', onUpdate);
      socket.off('payment:updated', onUpdate);
    };
  }, [orderId, accessToken]);

  const handleCancel = async () => {
    if (!order) return;
    const reason = window.prompt('Reason for cancelling this order?', 'Changed my mind');
    if (!reason) return;
    setCancelling(true);
    try {
      const res = await apiFetch<{ order: OrderInfo }>(
        `/api/public/orders/${order._id}/cancel`,
        {
          method: 'POST',
          auth: false,
          body: JSON.stringify({ accessToken: order.accessToken, reason }),
        },
      );
      setOrder(res.order);
      showToast('Order cancelled', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not cancel order', 'error');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory dark:bg-[#0c1411]">
        <Loader2 className="h-7 w-7 animate-spin text-saffron-500" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory p-6 dark:bg-[#0c1411]">
        <div className="card max-w-md p-6 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 font-display text-xl font-semibold">Order Unavailable</h1>
          <p className="mt-2 text-sm text-brand-900/65 dark:text-white/60">{error}</p>
          <Link to="/" className="btn-primary mt-5 inline-flex">
            Back Home
          </Link>
        </div>
      </div>
    );
  }

  const displayStatus: CustomerDisplayStatus = order.customerDisplayStatus || 'PENDING_APPROVAL';
  const isTerminated = order.status === 'REJECTED' || order.status === 'CANCELLED';

  const activeStepIndex = (() => {
    if (order.status === 'COMPLETED') return 3;
    if (order.status === 'SERVED') return 2;
    if (['APPROVED', 'PREPARING', 'READY'].includes(order.status)) return 1;
    return 0;
  })();

  const canPayNow =
    !isTerminated &&
    order.paymentStatus !== 'PAID' &&
    !(
      order.paymentMode === 'PAY_AFTER' &&
      restaurant?.paymentSettings.billPayableAfterStatus === 'SERVED' &&
      !['SERVED', 'COMPLETED'].includes(order.status)
    );

  return (
    <div className="min-h-screen bg-ivory pb-16 dark:bg-[#0c1411]">
      <header className="sticky top-0 z-30 border-b border-brand-900/10 bg-white/95 backdrop-blur-md dark:border-white/10 dark:bg-[#111b17]/95">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <Link
            to={`/t/${order.tableToken}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-800 hover:underline dark:text-saffron-300"
          >
            <ArrowLeft className="h-4 w-4" /> Menu
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to={`/t/${order.tableToken}/history`}
              className="inline-flex items-center gap-1 rounded-full border border-brand-900/15 px-2.5 py-1 text-[11px] font-semibold dark:border-white/15"
            >
              <History className="h-3 w-3" /> History
            </Link>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
              <Wifi className="h-3 w-3" /> Live
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 pt-6">
        <section className="card p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-900/55 dark:text-white/50">
                Table {order.tableNumber} · {restaurant?.name}
              </p>
              <h1 className="mt-0.5 font-display text-3xl font-semibold">{order.orderCode}</h1>
              <p className="mt-1 text-xs text-brand-900/55 dark:text-white/50">
                Placed {formatDateTime(order.createdAt)} ·{' '}
                {order.paymentMode === 'PAY_NOW' ? 'Pay Before Eating' : 'Pay After Eating'}
              </p>
            </div>
            <CustomerStatusBadge
              status={displayStatus}
              pulse={!isTerminated && order.status !== 'COMPLETED'}
            />
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide ${
                order.paymentStatus === 'PAID'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                  : order.paymentStatus === 'FAILED'
                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
              }`}
            >
              {order.paymentStatus === 'PAID'
                ? 'Payment Successful'
                : order.paymentStatus === 'FAILED'
                  ? 'Payment Failed'
                  : 'Payment Pending'}
            </span>
          </div>

          {order.paymentStatus === 'PAID' && (
            <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-50 p-4 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Payment Successful — {formatINR(order.pricing.totalPaise)}
              </div>
              <p className="mt-1">
                Method: <strong>{order.paymentMethod || 'UPI'}</strong> · Paid on{' '}
                {formatDateTime(order.paidAt || order.updatedAt)}
              </p>
              {order.transactionId && (
                <p className="mt-0.5 font-mono text-[11px] opacity-85">
                  Transaction ID: {order.transactionId}
                </p>
              )}
            </div>
          )}

          {isTerminated ? (
            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-50 p-4 text-sm text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
              <div>
                <p className="font-bold">Order {order.status}</p>
                <p className="mt-0.5 text-xs opacity-85">
                  {order.rejectionReason || order.cancelReason || 'Order was closed.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex items-center justify-between">
              {CUSTOMER_STEPS.map((step, idx) => {
                const done = idx <= activeStepIndex;
                const active = idx === activeStepIndex;
                return (
                  <div key={step.id} className="flex flex-1 flex-col items-center">
                    <div className="relative flex w-full items-center justify-center">
                      {idx > 0 && (
                        <div
                          className={`absolute right-1/2 top-1/2 h-0.5 w-full -translate-y-1/2 ${
                            idx <= activeStepIndex
                              ? 'bg-emerald-500'
                              : 'bg-brand-900/15 dark:bg-white/15'
                          }`}
                        />
                      )}
                      <div
                        className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold ${
                          active
                            ? 'border-saffron-500 bg-saffron-500 text-white ring-4 ring-saffron-500/20'
                            : done
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-brand-900/20 bg-white text-brand-900/35 dark:border-white/20 dark:bg-[#141f1b]'
                        }`}
                      >
                        {done ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
                      </div>
                    </div>
                    <span
                      className={`mt-2 text-center text-[10px] font-semibold uppercase tracking-wide ${
                        active
                          ? 'text-saffron-600 dark:text-saffron-400'
                          : done
                            ? 'text-brand-900 dark:text-white'
                            : 'text-brand-900/40 dark:text-white/35'
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-2.5">
            {canPayNow && (
              <button onClick={() => setShowPayment(true)} className="btn-accent flex-1 py-3">
                <CreditCard className="h-4 w-4" />
                Pay Now · {formatINR(order.pricing.totalPaise)}
              </button>
            )}
            <button
              onClick={() => downloadInvoicePdf(order, restaurant)}
              className="btn-primary flex-1 py-3"
            >
              <Download className="h-4 w-4" />
              {order.paymentStatus === 'PAID' ? 'Download PDF Receipt' : 'Download Bill PDF'}
            </button>
            <button onClick={() => setShowInvoice(true)} className="btn-secondary px-3 py-3">
              <Receipt className="h-4 w-4" />
            </button>
            {order.status === 'PLACED' && (
              <button
                disabled={cancelling}
                onClick={handleCancel}
                className="btn-secondary text-rose-700 hover:bg-rose-50 dark:text-rose-300"
              >
                Cancel
              </button>
            )}
          </div>

          {order.paymentStatus !== 'PAID' &&
            order.paymentMode === 'PAY_AFTER' &&
            restaurant?.paymentSettings.billPayableAfterStatus === 'SERVED' &&
            !['SERVED', 'COMPLETED', 'REJECTED', 'CANCELLED'].includes(order.status) && (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-brand-900/60 dark:text-white/55">
                <Clock className="h-3.5 w-3.5 text-amber-500" />
                Payment becomes active once the kitchen marks your order as SERVED.
              </p>
            )}
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Ordered Items</h2>
          <div className="mt-3 divide-y divide-brand-900/10 dark:divide-white/10">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex items-start justify-between py-2.5 text-sm">
                <div className="flex items-start gap-2.5">
                  <DietaryBadge dietary={item.dietary} />
                  <div>
                    <p className="font-medium">
                      {item.qty} × {item.name}
                    </p>
                    {item.notes && (
                      <p className="text-xs italic text-saffron-600 dark:text-saffron-400">
                        Note: {item.notes}
                      </p>
                    )}
                  </div>
                </div>
                <span className="font-semibold">{formatINR(item.lineTotalPaise)}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 space-y-1 border-t border-brand-900/10 pt-3 text-xs dark:border-white/10">
            <div className="flex justify-between">
              <span className="text-brand-900/60 dark:text-white/55">Subtotal</span>
              <span>{formatINR(order.pricing.subtotalPaise)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-brand-900/60 dark:text-white/55">
                CGST ({order.pricing.cgstPercent}%) + SGST ({order.pricing.sgstPercent}%)
              </span>
              <span>{formatINR(order.pricing.cgstPaise + order.pricing.sgstPaise)}</span>
            </div>
            {order.pricing.serviceChargePaise > 0 && (
              <div className="flex justify-between">
                <span className="text-brand-900/60 dark:text-white/55">
                  Service Charge ({order.pricing.serviceChargePercent}%)
                </span>
                <span>{formatINR(order.pricing.serviceChargePaise)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1.5 text-base font-bold">
              <span>Total</span>
              <span>{formatINR(order.pricing.totalPaise)}</span>
            </div>
          </div>
        </section>
      </main>

      {showInvoice && (
        <InvoiceModal order={order} restaurant={restaurant} onClose={() => setShowInvoice(false)} />
      )}
      {showPayment && (
        <PaymentModal
          order={order}
          onClose={() => setShowPayment(false)}
          onPaid={(updated) => {
            setOrder(updated);
            setShowPayment(false);
          }}
        />
      )}
    </div>
  );
}
