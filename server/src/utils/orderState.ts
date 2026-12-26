// Admin-Controlled TableFlow Workflow:
// Customer places order -> PLACED (displays as "PENDING APPROVAL")
// Admin approves -> APPROVED (displays as "APPROVED / PROCESSING", appears in Kitchen!)
// Admin marks Served -> SERVED (displays as "SERVED" across Customer, Kitchen, Admin)
// Admin closes bill -> COMPLETED (appears in History)
// Payment -> PENDING / PAID / FAILED

export type KitchenStatus =
  | 'AWAITING_APPROVAL'
  | 'APPROVED'
  | 'PREPARING'
  | 'READY'
  | 'SERVED'
  | 'REJECTED'
  | 'CANCELLED';

export type OrderStatus =
  | 'PLACED'
  | 'APPROVED'
  | 'PREPARING'
  | 'READY'
  | 'SERVED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export type CustomerDisplayStatus =
  | 'PENDING_APPROVAL'
  | 'APPROVED_PROCESSING'
  | 'SERVED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export type PaymentStatus = 'UNPAID' | 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';

export type StaffRole = 'ADMIN' | 'KITCHEN';

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['PREPARING', 'READY', 'SERVED', 'CANCELLED'],
  PREPARING: ['READY', 'SERVED', 'CANCELLED'],
  READY: ['SERVED'],
  SERVED: ['COMPLETED'],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
};

// In this phase, Admin controls order status changes
export const TRANSITION_ROLES: Record<OrderStatus, StaffRole[]> = {
  PLACED: ['ADMIN'],
  APPROVED: ['ADMIN'],
  PREPARING: ['ADMIN'],
  READY: ['ADMIN'],
  SERVED: ['ADMIN'],
  COMPLETED: ['ADMIN'],
  REJECTED: ['ADMIN'],
  CANCELLED: ['ADMIN'],
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canRoleTransitionTo(role: StaffRole, to: OrderStatus): boolean {
  return TRANSITION_ROLES[to]?.includes(role) ?? false;
}

export function computeCustomerStatus(
  orderStatus: OrderStatus,
  _paymentMode: 'PAY_NOW' | 'PAY_AFTER',
  _paymentStatus: PaymentStatus,
): CustomerDisplayStatus {
  if (orderStatus === 'REJECTED') return 'REJECTED';
  if (orderStatus === 'CANCELLED') return 'CANCELLED';
  if (orderStatus === 'COMPLETED') return 'COMPLETED';
  if (orderStatus === 'SERVED') return 'SERVED';
  if (orderStatus === 'APPROVED' || orderStatus === 'PREPARING' || orderStatus === 'READY') {
    return 'APPROVED_PROCESSING';
  }
  return 'PENDING_APPROVAL';
}
