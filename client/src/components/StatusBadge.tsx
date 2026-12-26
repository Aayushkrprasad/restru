import type { CustomerDisplayStatus, KitchenStatus, OrderStatus, PaymentStatus } from '../types';
import {
  CUSTOMER_STATUS_META,
  KITCHEN_STATUS_META,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
} from '../lib/format';

export function CustomerStatusBadge({
  status,
  pulse = false,
}: {
  status: CustomerDisplayStatus;
  pulse?: boolean;
}) {
  const meta = CUSTOMER_STATUS_META[status] || CUSTOMER_STATUS_META.PENDING_APPROVAL;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide ${meta.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot} ${pulse ? 'animate-pulse' : ''}`} />
      {meta.label}
    </span>
  );
}

export function KitchenStatusBadge({ status }: { status: KitchenStatus }) {
  const meta = KITCHEN_STATUS_META[status] || KITCHEN_STATUS_META.AWAITING_APPROVAL;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${meta.className}`}>
      {meta.label}
    </span>
  );
}

export function OrderStatusBadge({
  status,
  pulse = false,
}: {
  status: OrderStatus;
  pulse?: boolean;
}) {
  const meta = ORDER_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${meta.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot} ${pulse ? 'animate-pulse' : ''}`} />
      {meta.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const meta = PAYMENT_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}
