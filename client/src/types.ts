export type StaffRole = 'ADMIN' | 'KITCHEN';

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

export interface RestaurantInfo {
  _id?: string;
  name: string;
  slug: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  website?: string;
  gstNumber: string;
  googlePlaceId?: string;
  location?: { lat: number; lng: number };
  openingHours?: string[];
  photos?: string[];
  rating?: number;
  userRatingsTotal?: number;
  currency: string;
  taxRates: {
    cgstPercent: number;
    sgstPercent: number;
    serviceChargePercent: number;
  };
  paymentSettings: {
    payBeforeEatingEnabled: boolean;
    payAfterEatingEnabled: boolean;
    holdKitchenUntilPaid: boolean;
    billPayableAfterStatus: 'PLACED' | 'SERVED';
    allowOfflinePayments: boolean;
  };
  invoicePrefix: string;
}

export interface TableInfo {
  id?: string;
  _id?: string;
  tableNumber: string;
  label: string;
  zone: string;
  capacity: number;
  qrToken: string;
  active?: boolean;
  currentStatus: 'AVAILABLE' | 'OCCUPIED' | 'BILLING';
  qrUrl?: string;
  qrDataUrl?: string;
}

export interface CategoryInfo {
  _id: string;
  name: string;
  description: string;
  sortOrder: number;
  active: boolean;
}

export interface MenuItemInfo {
  _id: string;
  categoryId: string;
  name: string;
  description: string;
  pricePaise: number;
  imageUrl: string;
  dietary: 'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG';
  spiceLevel: 'NONE' | 'MILD' | 'MEDIUM' | 'HOT';
  allergens: string[];
  prepTimeMins: number;
  available: boolean;
  featured: boolean;
  orderCount: number;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  pricePaise: number;
  qty: number;
  notes: string;
  dietary: 'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG';
  imageUrl: string;
  lineTotalPaise: number;
}

export interface KitchenTicketInfo {
  _id: string;
  orderId: string;
  orderCode: string;
  tableId: string;
  tableNumber: string;
  items: Array<{
    menuItemId: string;
    name: string;
    qty: number;
    notes: string;
    dietary: 'VEG' | 'NON_VEG' | 'VEGAN' | 'EGG';
  }>;
  customerNote: string;
  paymentMode: 'PAY_NOW' | 'PAY_AFTER';
  kitchenStatus: KitchenStatus;
  rejectionReason?: string;
  orderTime: string;
  acceptedAt?: string;
  preparingAt?: string;
  readyAt?: string;
  servedAt?: string;
}

export interface OrderInfo {
  _id: string;
  restaurantId: string;
  tableId: string;
  tableNumber: string;
  tableToken: string;
  orderCode: string;
  kitchenTicketId?: string;
  kitchenStatus: KitchenStatus;
  accessToken: string;
  paymentMode: 'PAY_NOW' | 'PAY_AFTER';
  status: OrderStatus;
  customerDisplayStatus?: CustomerDisplayStatus;
  paymentStatus: PaymentStatus;
  customerNote: string;
  items: OrderItem[];
  pricing: {
    subtotalPaise: number;
    discountPaise: number;
    taxableAmountPaise: number;
    cgstPercent: number;
    cgstPaise: number;
    sgstPercent: number;
    sgstPaise: number;
    serviceChargePercent: number;
    serviceChargePaise: number;
    totalPaise: number;
  };
  rejectionReason?: string;
  cancelReason?: string;
  invoiceNumber?: string;
  paymentMethod?: string;
  transactionId?: string;
  paidAt?: string;
  servedAt?: string;
  closedAt?: string;
  statusHistory: Array<{
    status: string;
    byRole: string;
    byUserName: string;
    reason?: string;
    at: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentInfo {
  _id: string;
  orderId: string;
  orderCode: string;
  provider: 'razorpay' | 'demo' | 'offline';
  method: string;
  amountPaise: number;
  currency: string;
  status: 'CREATED' | 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  receiptRef?: string;
  recordedByName?: string;
  note?: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface StaffUser {
  id?: string;
  _id?: string;
  name: string;
  username: string;
  email?: string;
  role: StaffRole;
  active?: boolean;
  restaurantId?: string;
  lastLoginAt?: string;
}

export interface AuditLogInfo {
  _id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}
