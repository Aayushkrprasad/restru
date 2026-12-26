import type {
  CustomerDisplayStatus,
  KitchenStatus,
  OrderStatus,
  PaymentStatus,
} from '../types';

export function formatINR(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export function formatPdfINR(paise: number): string {
  return `Rs. ${(paise / 100).toFixed(2)}`;
}

export function formatTimeAgo(dateStr: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function minutesSince(dateStr: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000));
}

export function formatDateTime(dateStr?: string): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const CUSTOMER_STATUS_META: Record<
  CustomerDisplayStatus,
  { label: string; className: string; dot: string }
> = {
  PENDING_APPROVAL: {
    label: 'Pending Approval',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  APPROVED_PROCESSING: {
    label: 'Approved / Processing',
    className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
    dot: 'bg-sky-500',
  },
  SERVED: {
    label: 'Served',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-slate-100 text-slate-800 dark:bg-white/10 dark:text-white/80',
    dot: 'bg-slate-500',
  },
  REJECTED: {
    label: 'Rejected',
    className: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300',
    dot: 'bg-stone-500',
  },
};

export const KITCHEN_STATUS_META: Record<
  KitchenStatus,
  { label: string; className: string }
> = {
  AWAITING_APPROVAL: {
    label: 'Awaiting Approval',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  APPROVED: {
    label: 'Approved / Processing',
    className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  },
  PREPARING: {
    label: 'Preparing',
    className: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
  },
  READY: {
    label: 'Ready',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  SERVED: {
    label: 'Served',
    className: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300',
  },
  REJECTED: {
    label: 'Rejected',
    className: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300',
  },
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; className: string; dot: string }
> = {
  PLACED: { label: 'Pending Approval', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300', dot: 'bg-amber-500' },
  APPROVED: { label: 'Approved / Processing', className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300', dot: 'bg-sky-500' },
  PREPARING: { label: 'Preparing', className: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300', dot: 'bg-indigo-500' },
  READY: { label: 'Ready', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300', dot: 'bg-emerald-500' },
  SERVED: { label: 'Served', className: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300', dot: 'bg-teal-500' },
  COMPLETED: { label: 'Completed', className: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-white/75', dot: 'bg-slate-500' },
  REJECTED: { label: 'Rejected', className: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300', dot: 'bg-rose-500' },
  CANCELLED: { label: 'Cancelled', className: 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300', dot: 'bg-stone-500' },
};

export const PAYMENT_STATUS_META: Record<PaymentStatus, { label: string; className: string }> = {
  UNPAID: { label: 'Pending', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  PENDING: { label: 'Pending', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  PAID: { label: 'Paid', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  FAILED: { label: 'Failed', className: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' },
  REFUNDED: { label: 'Refunded', className: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300' },
};

export function playOrderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore autoplay errors
  }
}

export function generateIdempotencyKey(prefix = 'ord'): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${rand}`;
}
