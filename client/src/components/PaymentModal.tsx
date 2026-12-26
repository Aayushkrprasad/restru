import { useState } from 'react';
import {
  X,
  ShieldCheck,
  AlertTriangle,
  Loader2,
  CreditCard,
} from 'lucide-react';
import type { OrderInfo } from '../types';
import { apiFetch } from '../lib/api';
import { formatINR } from '../lib/format';
import { useToast } from '../context/ToastContext';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open(): void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PaymentModal({
  order,
  onClose,
  onPaid,
}: {
  order: OrderInfo;
  onClose: () => void;
  onPaid: (updated: OrderInfo) => void;
}) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notConfigured, setNotConfigured] = useState(false);

  const launchRazorpay = async () => {
    setLoading(true);
    setError('');
    setNotConfigured(false);

    try {
      const res = await apiFetch<{
        alreadyPaid?: boolean;
        order?: OrderInfo;
        gateway?: {
          provider: string;
          gatewayOrderId: string;
          amountPaise: number;
          currency: string;
          keyId: string;
        };
      }>(`/api/public/orders/${order._id}/pay/initiate`, {
        method: 'POST',
        auth: false,
        body: JSON.stringify({
          accessToken: order.accessToken,
          method: 'UPI',
        }),
      });

      if (res.alreadyPaid && res.order) {
        onPaid(res.order);
        return;
      }

      if (!res.gateway?.keyId) {
        setNotConfigured(true);
        setError('Razorpay gateway key was not returned by server.');
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setError('Could not load Razorpay Checkout SDK. Check your internet connection.');
        return;
      }

      const rzp = new window.Razorpay({
        key: res.gateway.keyId,
        amount: res.gateway.amountPaise,
        currency: res.gateway.currency,
        name: 'TableFlow',
        description: `Order ${order.orderCode} (Table ${order.tableNumber})`,
        order_id: res.gateway.gatewayOrderId,
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verified = await apiFetch<{ order: OrderInfo }>(
              `/api/public/orders/${order._id}/pay/verify`,
              {
                method: 'POST',
                auth: false,
                body: JSON.stringify({
                  accessToken: order.accessToken,
                  ...response,
                }),
              },
            );
            showToast('Payment Successful! Verified by server.', 'success');
            onPaid(verified.order);
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message
                : 'Server-side payment verification failed',
            );
          }
        },
        modal: {
          ondismiss: () => setLoading(false),
        },
        theme: { color: '#142f26' },
      });

      rzp.open();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to initiate payment';
      if (msg.toLowerCase().includes('not configured')) {
        setNotConfigured(true);
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 text-brand-950 shadow-2xl dark:bg-[#141f1b] dark:text-white">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold">Pay Securely</h2>
            <p className="text-xs text-brand-900/60 dark:text-white/55">
              Order {order.orderCode} · Table {order.tableNumber}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-brand-900/10 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 rounded-xl bg-brand-900 px-4 py-3 text-white dark:bg-[#0e1714]">
          <span className="text-xs uppercase tracking-wide text-white/70">Total Payable</span>
          <p className="mt-1 font-display text-3xl font-semibold">
            {formatINR(order.pricing.totalPaise)}
          </p>
        </div>

        <div className="mb-4 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <p>
            Payments are verified server-side via Razorpay HMAC-SHA256 signatures and signed
            webhooks. This app never simulates or fakes payment confirmation.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-50 p-3.5 text-xs text-amber-950 dark:bg-amber-950/35 dark:text-amber-200">
            <div className="flex items-start gap-2 font-semibold">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>{notConfigured ? 'Payment Gateway Not Configured' : 'Payment Error'}</span>
            </div>
            <p className="mt-1 leading-relaxed opacity-90">{error}</p>
            {notConfigured && (
              <pre className="mt-2 overflow-x-auto rounded-lg bg-black/10 p-2 text-[10px] dark:bg-black/40">
{`RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...`}
              </pre>
            )}
          </div>
        )}

        <div className="flex gap-2">
          <button disabled={loading} onClick={launchRazorpay} className="btn-accent flex-1 py-3">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CreditCard className="h-4 w-4" />
            )}
            Pay with Razorpay (UPI / Card)
          </button>
          <button onClick={onClose} className="btn-secondary">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
