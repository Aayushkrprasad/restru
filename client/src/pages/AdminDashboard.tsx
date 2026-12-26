import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  BarChart3,
  Receipt,
  CreditCard,
  UtensilsCrossed,
  QrCode,
  Users,
  MapPin,
  ScrollText,
  Plus,
  Trash2,
  RotateCw,
  Download,
  ExternalLink,
  Upload,
  Check,
  X,
  Pencil,
  Search,
  Banknote,
  CheckCircle2,
  RefreshCw,
  Globe,
  Clock,
  Star,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { apiFetch, resolveMediaUrl } from '../lib/api';
import { formatDateTime, formatINR, playOrderChime } from '../lib/format';
import { downloadInvoicePdf } from '../lib/pdf';
import { getSocket } from '../lib/socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StaffShell } from '../components/StaffShell';
import { DietaryBadge } from '../components/DietaryBadge';
import {
  KitchenStatusBadge,
  OrderStatusBadge,
  PaymentStatusBadge,
} from '../components/StatusBadge';
import { InvoiceModal } from '../components/InvoiceModal';
import { PaymentModal } from '../components/PaymentModal';
import type {
  AuditLogInfo,
  CategoryInfo,
  MenuItemInfo,
  OrderInfo,
  PaymentInfo,
  RestaurantInfo,
  StaffRole,
  StaffUser,
  TableInfo,
} from '../types';

type TabId =
  | 'ORDERS'
  | 'PAYMENTS'
  | 'ANALYTICS'
  | 'RESTAURANT'
  | 'MENU'
  | 'TABLES'
  | 'STAFF'
  | 'AUDIT';

interface AnalyticsPayload {
  summary: {
    totalRevenuePaise: number;
    dailyRevenuePaise: number;
    monthlyRevenuePaise: number;
    unpaidRevenuePaise: number;
    totalOrders: number;
    paidOrdersCount: number;
    activeOrdersCount: number;
    cancelledOrRejectedCount: number;
    avgOrderValuePaise: number;
    tablesCount: number;
    menuCount: number;
  };
  dailyTrend: Array<{ date: string; revenue: number; orders: number }>;
  popularItems: Array<{ name: string; qty: number; revenue: number; dietary: string }>;
  paymentSplit: Array<{ name: string; value: number }>;
}

interface PlaceSearchHit {
  placeId: string;
  name: string;
  address: string;
  rating?: number;
  userRatingsTotal?: number;
}

const PIE_COLORS = ['#1f5242', '#c85a32'];

export function AdminDashboard() {
  const { token, restaurant: authRestaurant } = useAuth();
  const { showToast } = useToast();
  const [tab, setTab] = useState<TabId>('ORDERS');

  const [orders, setOrders] = useState<OrderInfo[]>([]);
  const [orderFilter, setOrderFilter] = useState<'ALL' | 'PENDING' | 'UNPAID' | 'COMPLETED'>('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [payments, setPayments] = useState<PaymentInfo[]>([]);

  const [days, setDays] = useState(30);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);

  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemInfo[]>([]);
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(authRestaurant);
  const [googlePlacesConfigured, setGooglePlacesConfigured] = useState<boolean>(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogInfo[]>([]);

  // Billing modals
  const [invoiceOrder, setInvoiceOrder] = useState<OrderInfo | null>(null);
  const [qrOrder, setQrOrder] = useState<OrderInfo | null>(null);
  const [offlineOrder, setOfflineOrder] = useState<OrderInfo | null>(null);
  const [offlineMethod, setOfflineMethod] = useState<'CASH' | 'OFFLINE_CARD' | 'OFFLINE_UPI'>('CASH');
  const [receiptRef, setReceiptRef] = useState('');
  const [offlineNote, setOfflineNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Google Places search
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeHits, setPlaceHits] = useState<PlaceSearchHit[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [importingPlaceId, setImportingPlaceId] = useState<string | null>(null);
  const [placesError, setPlacesError] = useState('');

  // Menu/Table/Staff forms
  const [newCategoryName, setNewCategoryName] = useState('');
  const [itemModal, setItemModal] = useState<Partial<MenuItemInfo> | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [newTable, setNewTable] = useState({ tableNumber: '', label: '', zone: 'Main Hall', capacity: 4 });
  const [totalTablesInput, setTotalTablesInput] = useState('10');
  const [newStaff, setNewStaff] = useState({ name: '', username: '', email: '', password: '', role: 'KITCHEN' as StaffRole });

  const loadOrders = useCallback(async () => {
    const res = await apiFetch<{ orders: OrderInfo[] }>('/api/staff/orders?limit=200');
    setOrders(res.orders);
  }, []);

  const loadPayments = useCallback(async () => {
    const res = await apiFetch<{ payments: PaymentInfo[] }>('/api/staff/payments');
    setPayments(res.payments);
  }, []);

  const loadAnalytics = useCallback(async () => {
    const res = await apiFetch<AnalyticsPayload>(`/api/admin/analytics?days=${days}`);
    setAnalytics(res);
  }, [days]);

  const loadMenu = useCallback(async () => {
    const [catRes, itemRes] = await Promise.all([
      apiFetch<{ categories: CategoryInfo[] }>('/api/admin/categories'),
      apiFetch<{ items: MenuItemInfo[] }>('/api/admin/menu-items'),
    ]);
    setCategories(catRes.categories);
    setMenuItems(itemRes.items);
  }, []);

  const loadTables = useCallback(async () => {
    const res = await apiFetch<{ tables: TableInfo[] }>('/api/admin/tables');
    setTables(res.tables);
  }, []);

  const loadStaff = useCallback(async () => {
    const res = await apiFetch<{ staff: StaffUser[] }>('/api/admin/staff');
    setStaff(res.staff);
  }, []);

  const loadRestaurant = useCallback(async () => {
    const res = await apiFetch<{
      restaurant: RestaurantInfo;
      googlePlacesConfigured: boolean;
    }>('/api/admin/restaurant');
    setRestaurant(res.restaurant);
    setGooglePlacesConfigured(res.googlePlacesConfigured);
  }, []);

  const loadAudit = useCallback(async () => {
    const res = await apiFetch<{ logs: AuditLogInfo[] }>('/api/admin/audit-logs');
    setAuditLogs(res.logs);
  }, []);

  useEffect(() => {
    loadOrders().catch(() => {});
    loadRestaurant().catch(() => {});
  }, [loadOrders, loadRestaurant]);

  useEffect(() => {
    const run = async () => {
      try {
        if (tab === 'ORDERS') await loadOrders();
        if (tab === 'PAYMENTS') {
          await Promise.all([loadPayments(), loadOrders()]);
        }
        if (tab === 'ANALYTICS') await loadAnalytics();
        if (tab === 'RESTAURANT') await loadRestaurant();
        if (tab === 'MENU') await loadMenu();
        if (tab === 'TABLES') await loadTables();
        if (tab === 'STAFF') await loadStaff();
        if (tab === 'AUDIT') await loadAudit();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to load data', 'error');
      }
    };
    run();
  }, [
    tab,
    loadOrders,
    loadPayments,
    loadAnalytics,
    loadRestaurant,
    loadMenu,
    loadTables,
    loadStaff,
    loadAudit,
    showToast,
  ]);

  // Live Socket.IO updates across ALL orders & verified payments!
  useEffect(() => {
    const socket = getSocket();
    if (token) socket.emit('join:staff', token);

    const onCreated = (payload: { order?: OrderInfo }) => {
      if (!payload.order) return;
      setOrders((prev) => [payload.order!, ...prev.filter((o) => o._id !== payload.order!._id)]);
      playOrderChime();
      showToast(
        `New Order ${payload.order.orderCode} at Table ${payload.order.tableNumber}`,
        'info',
      );
    };

    const onUpdated = (payload: { order?: OrderInfo }) => {
      if (!payload.order) return;
      setOrders((prev) => [payload.order!, ...prev.filter((o) => o._id !== payload.order!._id)]);
    };

    const onPaymentUpdated = (payload: {
      order?: OrderInfo;
      paymentStatus?: string;
      transactionId?: string;
      paymentMethod?: string;
      amountPaise?: number;
    }) => {
      if (payload.order) {
        setOrders((prev) => [payload.order!, ...prev.filter((o) => o._id !== payload.order!._id)]);
      }
      if (payload.paymentStatus === 'PAID' && payload.order) {
        playOrderChime();
        showToast(
          `Payment Received! ${payload.order.orderCode} (Table ${payload.order.tableNumber}) · ${formatINR(payload.amountPaise || payload.order.pricing.totalPaise)} · ${payload.paymentMethod || 'UPI'}`,
          'success',
        );
        loadPayments().catch(() => {});
      }
    };

    socket.on('order:created', onCreated);
    socket.on('order:updated', onUpdated);
    socket.on('payment:updated', onPaymentUpdated);
    return () => {
      socket.off('order:created', onCreated);
      socket.off('order:updated', onUpdated);
      socket.off('payment:updated', onPaymentUpdated);
    };
  }, [token, showToast, loadPayments]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter === 'PENDING' && ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(o.status)) return false;
      if (orderFilter === 'UNPAID' && (o.paymentStatus === 'PAID' || ['CANCELLED', 'REJECTED'].includes(o.status))) return false;
      if (orderFilter === 'COMPLETED' && o.status !== 'COMPLETED') return false;
      if (q) {
        return (
          o.orderCode.toLowerCase().includes(q) ||
          o.tableNumber.toLowerCase().includes(q) ||
          (o.invoiceNumber || '').toLowerCase().includes(q) ||
          (o.transactionId || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, orderFilter, orderSearch]);

  const recordOfflinePayment = async () => {
    if (!offlineOrder) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ order: OrderInfo }>(
        `/api/staff/orders/${offlineOrder._id}/offline-payment`,
        {
          method: 'POST',
          body: JSON.stringify({
            method: offlineMethod,
            receiptRef: receiptRef.trim() || undefined,
            note: offlineNote.trim() || undefined,
          }),
        },
      );
      setOrders((prev) => prev.map((o) => (o._id === res.order._id ? res.order : o)));
      setOfflineOrder(null);
      setReceiptRef('');
      setOfflineNote('');
      showToast(`Recorded ${offlineMethod} payment for ${res.order.orderCode}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Settlement failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const updateOrderStatus = async (order: OrderInfo, status: 'APPROVED' | 'SERVED' | 'COMPLETED' | 'REJECTED', reason?: string) => {
    try {
      const res = await apiFetch<{ order: OrderInfo }>(
        `/api/staff/orders/${order._id}/status`,
        { method: 'PATCH', body: JSON.stringify({ status, reason }) },
      );
      setOrders((prev) => prev.map((o) => (o._id === res.order._id ? res.order : o)));
      showToast(`${res.order.orderCode} → ${status}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const approveOrder = (order: OrderInfo) => updateOrderStatus(order, 'APPROVED');
  const markServed = (order: OrderInfo) => updateOrderStatus(order, 'SERVED');
  const rejectOrder = (order: OrderInfo) => {
    const reason = window.prompt(`Reason for rejecting ${order.orderCode}?`, 'Item unavailable');
    if (!reason || reason.trim().length < 3) return;
    updateOrderStatus(order, 'REJECTED', reason.trim());
  };
  const closeBill = (order: OrderInfo) => updateOrderStatus(order, 'COMPLETED');

  // --- Google Places Search & Import ---
  const searchGooglePlaces = async () => {
    if (placeQuery.trim().length < 2) return;
    setSearchingPlaces(true);
    setPlacesError('');
    setPlaceHits([]);
    try {
      const res = await apiFetch<{ places: PlaceSearchHit[]; configured: boolean }>(
        `/api/admin/places/search?query=${encodeURIComponent(placeQuery.trim())}`,
      );
      setPlaceHits(res.places || []);
      if ((res.places || []).length === 0) {
        setPlacesError('No matching restaurants found. Try adding your city name.');
      }
    } catch (err) {
      setPlacesError(err instanceof Error ? err.message : 'Google Places search failed');
    } finally {
      setSearchingPlaces(false);
    }
  };

  const importPlaceDetails = async (placeId: string) => {
    setImportingPlaceId(placeId);
    try {
      const res = await apiFetch<{ place: Partial<RestaurantInfo> & { placeId: string } }>(
        `/api/admin/places/details/${encodeURIComponent(placeId)}`,
      );
      const p = res.place;
      setRestaurant((prev) =>
        prev
          ? {
              ...prev,
              googlePlaceId: p.placeId,
              name: p.name || prev.name,
              address: p.address || prev.address,
              phone: p.phone || prev.phone,
              website: p.website || prev.website,
              location: p.location || prev.location,
              openingHours: p.openingHours || prev.openingHours,
              photos: p.photos && p.photos.length > 0 ? p.photos : prev.photos,
              rating: p.rating,
              userRatingsTotal: p.userRatingsTotal,
            }
          : prev,
      );
      setPlaceHits([]);
      showToast('Restaurant details imported! Review and click Save Configuration.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import failed', 'error');
    } finally {
      setImportingPlaceId(null);
    }
  };

  const saveRestaurant = async () => {
    if (!restaurant) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ restaurant: RestaurantInfo }>('/api/admin/restaurant', {
        method: 'PATCH',
        body: JSON.stringify({
          name: restaurant.name,
          tagline: restaurant.tagline,
          address: restaurant.address,
          phone: restaurant.phone,
          email: restaurant.email,
          website: restaurant.website || '',
          gstNumber: restaurant.gstNumber,
          googlePlaceId: restaurant.googlePlaceId,
          location: restaurant.location,
          openingHours: restaurant.openingHours,
          photos: restaurant.photos,
          rating: restaurant.rating,
          userRatingsTotal: restaurant.userRatingsTotal,
          invoicePrefix: restaurant.invoicePrefix,
          taxRates: restaurant.taxRates,
          paymentSettings: restaurant.paymentSettings,
        }),
      });
      setRestaurant(res.restaurant);
      showToast('Restaurant & billing settings saved!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  // --- Menu helpers ---
  const addCategory = async () => {
    if (newCategoryName.trim().length < 2) return;
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCategoryName.trim(), sortOrder: categories.length + 1 }),
      });
      setNewCategoryName('');
      await loadMenu();
      showToast('Category created', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed', 'error');
    }
  };

  const toggleAvailability = async (item: MenuItemInfo) => {
    try {
      await apiFetch(`/api/admin/menu-items/${item._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ available: !item.available }),
      });
      setMenuItems((prev) =>
        prev.map((m) => (m._id === item._id ? { ...m, available: !m.available } : m)),
      );
      showToast(`${item.name} is now ${!item.available ? 'Available' : 'Sold Out'}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !itemModal) return;
    setUploadingImage(true);
    try {
      const form = new FormData();
      form.append('image', file);
      const res = await apiFetch<{ imageUrl: string }>('/api/admin/upload-image', {
        method: 'POST',
        body: form,
      });
      setItemModal((prev) => (prev ? { ...prev, imageUrl: res.imageUrl } : null));
      showToast('Image uploaded!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingImage(false);
    }
  };

  const saveMenuItem = async () => {
    if (!itemModal) return;
    try {
      const payload = {
        categoryId: itemModal.categoryId || categories[0]?._id,
        name: itemModal.name || '',
        description: itemModal.description || '',
        pricePaise: Number(itemModal.pricePaise || 0),
        imageUrl: itemModal.imageUrl || '',
        dietary: itemModal.dietary || 'VEG',
        spiceLevel: itemModal.spiceLevel || 'NONE',
        prepTimeMins: Number(itemModal.prepTimeMins || 15),
        available: itemModal.available ?? true,
        featured: itemModal.featured ?? false,
        allergens: itemModal.allergens || [],
      };
      if (itemModal._id) {
        await apiFetch(`/api/admin/menu-items/${itemModal._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/admin/menu-items', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setItemModal(null);
      await loadMenu();
      showToast('Menu updated live for all customers!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  };

  const deleteMenuItem = async (id: string) => {
    if (!window.confirm('Delete this dish permanently?')) return;
    try {
      await apiFetch(`/api/admin/menu-items/${id}`, { method: 'DELETE' });
      setMenuItems((prev) => prev.filter((m) => m._id !== id));
      showToast('Menu item deleted', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const bulkGenerateTables = async () => {
    const count = Number(totalTablesInput);
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      showToast('Enter a valid number of tables (1–100)', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ createdCount: number; tables: TableInfo[] }>(
        '/api/admin/tables/bulk',
        {
          method: 'POST',
          body: JSON.stringify({ totalTables: count, defaultCapacity: 4, zone: 'Main Hall' }),
        },
      );
      setTables(res.tables);
      showToast(`Generated ${res.createdCount} new tables with unique QR codes!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk generation failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const createTable = async () => {
    if (!newTable.tableNumber.trim()) return;
    try {
      await apiFetch('/api/admin/tables', { method: 'POST', body: JSON.stringify(newTable) });
      setNewTable({ tableNumber: '', label: '', zone: 'Main Hall', capacity: 4 });
      await loadTables();
      showToast('Table & dynamic QR created!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed', 'error');
    }
  };

  const rotateQr = async (id: string) => {
    try {
      await apiFetch(`/api/admin/tables/${id}/rotate-qr`, { method: 'POST' });
      await loadTables();
      showToast('QR token rotated — old QR is now invalid', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Rotation failed', 'error');
    }
  };

  const createStaff = async () => {
    try {
      await apiFetch('/api/admin/staff', { method: 'POST', body: JSON.stringify(newStaff) });
      setNewStaff({ name: '', username: '', email: '', password: '', role: 'KITCHEN' });
      await loadStaff();
      showToast('Account created', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed', 'error');
    }
  };

  const tabs: Array<{ id: TabId; label: string; icon: typeof Receipt }> = [
    { id: 'ORDERS', label: 'Orders & Billing', icon: Receipt },
    { id: 'PAYMENTS', label: 'Payments', icon: CreditCard },
    { id: 'ANALYTICS', label: 'Sales Reports', icon: BarChart3 },
    { id: 'RESTAURANT', label: 'Restaurant & Places', icon: MapPin },
    { id: 'MENU', label: 'Menu & Items', icon: UtensilsCrossed },
    { id: 'TABLES', label: 'Tables & QR', icon: QrCode },
    { id: 'STAFF', label: 'Staff', icon: Users },
    { id: 'AUDIT', label: 'Audit Log', icon: ScrollText },
  ];

  const unpaidTotal = orders
    .filter((o) => o.paymentStatus !== 'PAID' && !['CANCELLED', 'REJECTED'].includes(o.status))
    .reduce((s, o) => s + o.pricing.totalPaise, 0);
  const paidTotal = orders
    .filter((o) => o.paymentStatus === 'PAID')
    .reduce((s, o) => s + o.pricing.totalPaise, 0);

  return (
    <StaffShell
      title="Admin / Billing Panel"
      subtitle="Central controller for incoming orders, linked kitchen status, GST billing, verified payments, Google Places & menu management."
      actions={
        <button onClick={loadOrders} className="btn-secondary text-xs">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      }
    >
      {/* Tabs */}
      <div className="mb-6 flex gap-1.5 overflow-x-auto rounded-2xl border border-brand-900/10 bg-white p-1.5 dark:border-white/10 dark:bg-[#141f1b]">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-brand-800 text-white shadow-sm dark:bg-saffron-500'
                  : 'text-brand-900/65 hover:bg-brand-50 dark:text-white/65 dark:hover:bg-white/10'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ORDERS & BILLING TAB */}
      {tab === 'ORDERS' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-900/55 dark:text-white/50">
                Active Orders
              </p>
              <p className="mt-1 font-display text-2xl font-semibold">
                {orders.filter((o) => !['COMPLETED', 'CANCELLED', 'REJECTED'].includes(o.status)).length}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-900/55 dark:text-white/50">
                Unpaid Bills
              </p>
              <p className="mt-1 font-display text-2xl font-semibold text-rose-600 dark:text-rose-400">
                {formatINR(unpaidTotal)}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-900/55 dark:text-white/50">
                Verified Collected
              </p>
              <p className="mt-1 font-display text-2xl font-semibold text-emerald-700 dark:text-emerald-400">
                {formatINR(paidTotal)}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1 rounded-xl bg-brand-900/5 p-1 dark:bg-white/5">
              {(['ALL', 'PENDING', 'UNPAID', 'COMPLETED'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setOrderFilter(f)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                    orderFilter === f
                      ? 'bg-white text-brand-900 shadow-sm dark:bg-brand-700 dark:text-white'
                      : 'text-brand-900/60 dark:text-white/60'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-900/40" />
              <input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Order ID, table, invoice, txn…"
                className="input-field pl-9"
              />
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-brand-900/10 bg-ivory/70 text-[11px] font-bold uppercase tracking-wider text-brand-900/60 dark:border-white/10 dark:bg-white/5 dark:text-white/55">
                  <tr>
                    <th className="px-4 py-3">Order / Table</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Kitchen Ticket</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Billing Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-900/10 dark:divide-white/10">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-sm opacity-60">
                        No matching orders.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((o) => (
                      <tr key={o._id} className="hover:bg-ivory/50 dark:hover:bg-white/[0.03]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-bold">{o.orderCode}</span>
                            <span className="rounded bg-brand-900/10 px-1.5 py-0.5 text-[10px] font-bold dark:bg-white/10">
                              T{o.tableNumber}
                            </span>
                          </div>
                          <p className="text-[11px] text-brand-900/55 dark:text-white/50">
                            {formatDateTime(o.createdAt)}
                          </p>
                        </td>
                        <td className="max-w-[220px] px-4 py-3 text-xs">
                          <p className="line-clamp-2">
                            {o.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <KitchenStatusBadge status={o.kitchenStatus} />
                            <OrderStatusBadge status={o.status} />
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <PaymentStatusBadge status={o.paymentStatus} />
                            <span className="text-[10px] font-mono opacity-65">
                              {o.transactionId || (o.paymentMode === 'PAY_NOW' ? 'Pay Now' : 'Pay After')}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-bold">
                          {formatINR(o.pricing.totalPaise)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {o.status === 'PLACED' && (
                              <>
                                <button
                                  onClick={() => approveOrder(o)}
                                  className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                                >
                                  <Check className="h-3.5 w-3.5" /> Approve
                                </button>
                                <button
                                  onClick={() => rejectOrder(o)}
                                  className="btn-secondary px-2 py-1.5 text-xs text-rose-700 dark:text-rose-300"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {['APPROVED', 'PREPARING', 'READY'].includes(o.status) && (
                              <button
                                onClick={() => markServed(o)}
                                className="inline-flex items-center gap-1 rounded-xl bg-teal-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Mark Served
                              </button>
                            )}
                            <button
                              onClick={() => downloadInvoicePdf(o, restaurant)}
                              className="btn-secondary px-2 py-1.5 text-xs"
                              title="Download PDF Invoice"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => setInvoiceOrder(o)}
                              className="btn-secondary px-2.5 py-1.5 text-xs"
                            >
                              Bill
                            </button>
                            {o.paymentStatus !== 'PAID' &&
                              !['REJECTED', 'CANCELLED'].includes(o.status) && (
                                <>
                                  <button
                                    onClick={() => setQrOrder(o)}
                                    className="btn-secondary px-2 py-1.5 text-xs"
                                    title="Pay via Razorpay"
                                  >
                                    <QrCode className="h-3.5 w-3.5 text-saffron-500" />
                                  </button>
                                  <button
                                    onClick={() => setOfflineOrder(o)}
                                    className="btn-accent px-2.5 py-1.5 text-xs"
                                  >
                                    <Banknote className="h-3.5 w-3.5" /> Mark Paid
                                  </button>
                                </>
                              )}
                            {o.paymentStatus === 'PAID' && o.status === 'SERVED' && (
                              <button
                                onClick={() => closeBill(o)}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* PAYMENTS HISTORY TAB */}
      {tab === 'PAYMENTS' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-brand-900/10 bg-ivory/70 text-[11px] font-bold uppercase tracking-wider text-brand-900/60 dark:border-white/10 dark:bg-white/5 dark:text-white/55">
                <tr>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Transaction ID</th>
                  <th className="px-4 py-3">Method / Provider</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-900/10 dark:divide-white/10">
                {payments.map((p) => (
                  <tr key={p._id}>
                    <td className="px-4 py-3 font-bold">{p.orderCode}</td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {p.gatewayPaymentId || p.receiptRef || p.gatewayOrderId}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {p.method} <span className="opacity-60">({p.provider})</span>
                    </td>
                    <td className="px-4 py-3">
                      <PaymentStatusBadge
                        status={p.status === 'SUCCEEDED' ? 'PAID' : p.status === 'FAILED' ? 'FAILED' : 'PENDING'}
                      />
                    </td>
                    <td className="px-4 py-3 text-xs opacity-75">
                      {formatDateTime(p.verifiedAt || p.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      {formatINR(p.amountPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SALES ANALYTICS TAB */}
      {tab === 'ANALYTICS' && analytics && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">Daily &amp; Monthly Sales</h2>
            <div className="flex gap-1.5">
              {[7, 30, 90].map((d) => (
                <button
                  key={d}
                  onClick={() => setDays(d)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    days === d
                      ? 'bg-brand-800 text-white dark:bg-saffron-500'
                      : 'border border-brand-900/15 bg-white dark:border-white/10 dark:bg-[#141f1b]'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Today's Sales", value: formatINR(analytics.summary.dailyRevenuePaise) },
              { label: 'This Month', value: formatINR(analytics.summary.monthlyRevenuePaise) },
              { label: 'Avg. Order Value', value: formatINR(analytics.summary.avgOrderValuePaise) },
              { label: 'Unpaid Pending', value: formatINR(analytics.summary.unpaidRevenuePaise) },
            ].map((k) => (
              <div key={k.label} className="card p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-900/55 dark:text-white/50">
                  {k.label}
                </p>
                <p className="mt-1.5 font-display text-2xl font-semibold sm:text-3xl">{k.value}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="card p-5 lg:col-span-8">
              <h3 className="mb-4 font-semibold">Daily Revenue Trend (INR)</h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.dailyTrend}>
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1f5242" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#1f5242" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="date" fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip />
                    <Area type="monotone" dataKey="revenue" stroke="#1f5242" strokeWidth={2.5} fill="url(#revGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="card p-5 lg:col-span-4">
              <h3 className="mb-4 font-semibold">Pay Now vs Pay After</h3>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={analytics.paymentSplit} dataKey="value" nameKey="name" innerRadius={48} outerRadius={76} paddingAngle={4}>
                      {analytics.paymentSplit.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1 text-xs">
                {analytics.paymentSplit.map((p, i) => (
                  <div key={p.name} className="flex justify-between">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: PIE_COLORS[i] }} />
                      {p.name}
                    </span>
                    <span className="font-bold">{p.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="mb-4 font-semibold">Most Popular Dishes</h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.popularItems} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis type="number" fontSize={11} />
                  <YAxis dataKey="name" type="category" width={170} fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="qty" fill="#c85a32" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* RESTAURANT & GOOGLE PLACES TAB */}
      {tab === 'RESTAURANT' && restaurant && (
        <div className="space-y-6">
          <div className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-semibold">
                  Import Restaurant via Google Places API
                </h2>
                <p className="text-xs text-brand-900/60 dark:text-white/55">
                  Search &amp; import name, address, location, website, opening hours &amp; photos.
                  Your actual food menu is always managed inside TableFlow (not Google Maps).
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                  googlePlacesConfigured
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                }`}
              >
                {googlePlacesConfigured ? 'API Key Connected' : 'Key Required in .env'}
              </span>
            </div>

            {!googlePlacesConfigured && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Set <code>GOOGLE_PLACES_API_KEY</code> in <code>server/.env</code> to enable live
                  Google Places discovery. The API key stays strictly on the server (never exposed
                  to the browser). You can edit all restaurant details manually below anytime.
                </span>
              </div>
            )}

            <div className="mt-4 flex gap-2">
              <input
                value={placeQuery}
                onChange={(e) => setPlaceQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && searchGooglePlaces()}
                placeholder="Search restaurant name & city (e.g. MTR Lalbagh Bengaluru)"
                className="input-field flex-1"
              />
              <button
                disabled={searchingPlaces || !placeQuery.trim()}
                onClick={searchGooglePlaces}
                className="btn-primary"
              >
                {searchingPlaces ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                Search Places
              </button>
            </div>

            {placesError && (
              <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{placesError}</p>
            )}

            {placeHits.length > 0 && (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {placeHits.map((p) => (
                  <div
                    key={p.placeId}
                    className="flex items-start justify-between gap-3 rounded-xl border border-brand-900/10 bg-ivory/70 p-3 dark:border-white/10 dark:bg-[#0e1714]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{p.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs opacity-65">{p.address}</p>
                      {p.rating && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600">
                          <Star className="h-3 w-3 fill-current" /> {p.rating} ({p.userRatingsTotal || 0})
                        </p>
                      )}
                    </div>
                    <button
                      disabled={importingPlaceId === p.placeId}
                      onClick={() => importPlaceDetails(p.placeId)}
                      className="btn-accent shrink-0 px-3 py-1.5 text-xs"
                    >
                      {importingPlaceId === p.placeId ? '…' : 'Import'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Editable Restaurant Profile & GST/Policy Settings */}
          <div className="card space-y-5 p-6">
            <h3 className="font-display text-lg font-semibold">
              Restaurant Profile, GST &amp; Payment Policy
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text">Restaurant Name</label>
                <input
                  value={restaurant.name}
                  onChange={(e) => setRestaurant({ ...restaurant, name: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">GSTIN</label>
                <input
                  value={restaurant.gstNumber}
                  onChange={(e) => setRestaurant({ ...restaurant, gstNumber: e.target.value })}
                  className="input-field"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label-text">Address</label>
                <input
                  value={restaurant.address}
                  onChange={(e) => setRestaurant({ ...restaurant, address: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">Phone</label>
                <input
                  value={restaurant.phone}
                  onChange={(e) => setRestaurant({ ...restaurant, phone: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text flex items-center gap-1">
                  <Globe className="h-3 w-3" /> Website
                </label>
                <input
                  value={restaurant.website || ''}
                  onChange={(e) => setRestaurant({ ...restaurant, website: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">CGST %</label>
                <input
                  type="number"
                  step="0.5"
                  value={restaurant.taxRates.cgstPercent}
                  onChange={(e) =>
                    setRestaurant({
                      ...restaurant,
                      taxRates: { ...restaurant.taxRates, cgstPercent: Number(e.target.value) },
                    })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">SGST %</label>
                <input
                  type="number"
                  step="0.5"
                  value={restaurant.taxRates.sgstPercent}
                  onChange={(e) =>
                    setRestaurant({
                      ...restaurant,
                      taxRates: { ...restaurant.taxRates, sgstPercent: Number(e.target.value) },
                    })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">Service Charge %</label>
                <input
                  type="number"
                  step="0.5"
                  value={restaurant.taxRates.serviceChargePercent}
                  onChange={(e) =>
                    setRestaurant({
                      ...restaurant,
                      taxRates: { ...restaurant.taxRates, serviceChargePercent: Number(e.target.value) },
                    })
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">Pay After Eating Bill Trigger</label>
                <select
                  value={restaurant.paymentSettings.billPayableAfterStatus}
                  onChange={(e) =>
                    setRestaurant({
                      ...restaurant,
                      paymentSettings: {
                        ...restaurant.paymentSettings,
                        billPayableAfterStatus: e.target.value as 'PLACED' | 'SERVED',
                      },
                    })
                  }
                  className="input-field"
                >
                  <option value="SERVED">After Kitchen marks SERVED</option>
                  <option value="PLACED">Anytime after order placed</option>
                </select>
              </div>
            </div>

            {(restaurant.openingHours || []).length > 0 && (
              <div className="rounded-xl bg-ivory p-3.5 text-xs dark:bg-[#0e1714]">
                <p className="mb-1 flex items-center gap-1.5 font-bold uppercase tracking-wide opacity-65">
                  <Clock className="h-3.5 w-3.5" /> Opening Hours
                </p>
                {(restaurant.openingHours || []).map((h, i) => (
                  <p key={i} className="opacity-80">{h}</p>
                ))}
              </div>
            )}

            <div className="space-y-2 border-t border-brand-900/10 pt-4 text-sm dark:border-white/10">
              {[
                {
                  label: 'Enable Pay Now (before ordering/preparation)',
                  checked: restaurant.paymentSettings.payBeforeEatingEnabled,
                  onChange: (val: boolean) =>
                    setRestaurant({
                      ...restaurant,
                      paymentSettings: { ...restaurant.paymentSettings, payBeforeEatingEnabled: val },
                    }),
                },
                {
                  label: 'Hold Pay Now Kitchen ticket until payment is verified',
                  checked: restaurant.paymentSettings.holdKitchenUntilPaid,
                  onChange: (val: boolean) =>
                    setRestaurant({
                      ...restaurant,
                      paymentSettings: { ...restaurant.paymentSettings, holdKitchenUntilPaid: val },
                    }),
                },
                {
                  label: 'Enable Pay After Eating',
                  checked: restaurant.paymentSettings.payAfterEatingEnabled,
                  onChange: (val: boolean) =>
                    setRestaurant({
                      ...restaurant,
                      paymentSettings: { ...restaurant.paymentSettings, payAfterEatingEnabled: val },
                    }),
                },
                {
                  label: 'Allow Admin to record authorized offline Cash/Card/UPI payments',
                  checked: restaurant.paymentSettings.allowOfflinePayments,
                  onChange: (val: boolean) =>
                    setRestaurant({
                      ...restaurant,
                      paymentSettings: { ...restaurant.paymentSettings, allowOfflinePayments: val },
                    }),
                },
              ].map((t) => (
                <label key={t.label} className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={t.checked}
                    onChange={(e) => t.onChange(e.target.checked)}
                    className="h-4 w-4 rounded accent-brand-800"
                  />
                  <span>{t.label}</span>
                </label>
              ))}
            </div>

            <button disabled={busy} onClick={saveRestaurant} className="btn-primary">
              <Check className="h-4 w-4" /> Save Configuration
            </button>
          </div>
        </div>
      )}

      {/* MENU TAB */}
      {tab === 'MENU' && (
        <div className="space-y-6">
          <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="New category name"
                className="input-field max-w-xs"
              />
              <button onClick={addCategory} className="btn-secondary text-xs">
                <Plus className="h-4 w-4" /> Add Category
              </button>
            </div>
            <button
              onClick={() =>
                setItemModal({
                  categoryId: categories[0]?._id,
                  name: '',
                  description: '',
                  pricePaise: 25000,
                  dietary: 'VEG',
                  spiceLevel: 'MEDIUM',
                  prepTimeMins: 15,
                  available: true,
                  featured: false,
                  allergens: [],
                })
              }
              className="btn-accent text-xs"
            >
              <Plus className="h-4 w-4" /> Add Menu Item
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {menuItems.map((item) => (
              <div key={item._id} className="card flex overflow-hidden">
                <div className="w-24 shrink-0 bg-brand-900/5">
                  {item.imageUrl && (
                    <img src={resolveMediaUrl(item.imageUrl)} alt={item.name} className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="flex flex-1 flex-col justify-between p-3.5">
                  <div>
                    <div className="flex items-center justify-between">
                      <DietaryBadge dietary={item.dietary} />
                      <span className="text-sm font-bold">{formatINR(item.pricePaise)}</span>
                    </div>
                    <h4 className="mt-1 font-semibold leading-snug">{item.name}</h4>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <button
                      onClick={() => toggleAvailability(item)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        item.available
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                      }`}
                    >
                      {item.available ? 'Available' : 'Sold Out'}
                    </button>
                    <div className="flex gap-1">
                      <button onClick={() => setItemModal(item)} className="rounded-lg p-1.5 hover:bg-brand-900/10 dark:hover:bg-white/10">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => deleteMenuItem(item._id)} className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TABLES & QR TAB */}
      {tab === 'TABLES' && (
        <div className="space-y-6">
          <div className="card flex flex-wrap items-end justify-between gap-4 p-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="label-text">Set Total Number of Tables</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={totalTablesInput}
                  onChange={(e) => setTotalTablesInput(e.target.value)}
                  className="input-field w-32"
                />
              </div>
              <button disabled={busy} onClick={bulkGenerateTables} className="btn-primary">
                <QrCode className="h-4 w-4" /> Generate Tables &amp; QR Codes
              </button>
            </div>
            <p className="text-xs text-brand-900/60 dark:text-white/55">
              Currently active: <strong>{tables.length} tables</strong> (each with its own unique QR code)
            </p>
          </div>

          <div className="card grid gap-3 p-4 sm:grid-cols-5">
            <input value={newTable.tableNumber} onChange={(e) => setNewTable({ ...newTable, tableNumber: e.target.value })} placeholder="Single Table No. (e.g. 12)" className="input-field" />
            <input value={newTable.label} onChange={(e) => setNewTable({ ...newTable, label: e.target.value })} placeholder="Label" className="input-field" />
            <input value={newTable.zone} onChange={(e) => setNewTable({ ...newTable, zone: e.target.value })} placeholder="Zone" className="input-field" />
            <input type="number" min={1} max={30} value={newTable.capacity} onChange={(e) => setNewTable({ ...newTable, capacity: Number(e.target.value) })} className="input-field" />
            <button onClick={createTable} className="btn-accent"><Plus className="h-4 w-4" /> Add Table</button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {tables.map((t) => (
              <div key={t._id || t.qrToken} className="card flex flex-col items-center p-4 text-center">
                <div className="flex w-full items-center justify-between">
                  <span className="font-display text-lg font-semibold">Table {t.tableNumber}</span>
                  <span className="rounded-full bg-brand-900/5 px-2 py-0.5 text-[10px] font-bold dark:bg-white/10">{t.capacity} seats</span>
                </div>
                {t.qrDataUrl && <img src={t.qrDataUrl} alt={`QR Table ${t.tableNumber}`} className="my-3 h-40 w-40 rounded-xl bg-white p-2 shadow-sm" />}
                <div className="grid w-full grid-cols-3 gap-1.5">
                  <a href={t.qrUrl} target="_blank" rel="noreferrer" className="btn-secondary px-2 py-1.5 text-[11px]"><ExternalLink className="h-3.5 w-3.5" /> Open</a>
                  <a href={t.qrDataUrl} download={`tableflow-table-${t.tableNumber}.png`} className="btn-secondary px-2 py-1.5 text-[11px]"><Download className="h-3.5 w-3.5" /> PNG</a>
                  <button onClick={() => t._id && rotateQr(t._id)} className="btn-secondary px-2 py-1.5 text-[11px]"><RotateCw className="h-3.5 w-3.5" /> Rotate</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STAFF TAB (ADMIN & KITCHEN ONLY) */}
      {tab === 'STAFF' && (
        <div className="space-y-6">
          <div className="card grid gap-3 p-4 sm:grid-cols-5">
            <input value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} placeholder="Name" className="input-field" />
            <input value={newStaff.username} onChange={(e) => setNewStaff({ ...newStaff, username: e.target.value })} placeholder="Username" className="input-field" />
            <input type="password" value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} placeholder="Password (6+)" className="input-field" />
            <select value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value as StaffRole })} className="input-field">
              <option value="KITCHEN">KITCHEN</option>
              <option value="ADMIN">ADMIN</option>
            </select>
            <button onClick={createStaff} className="btn-primary"><Plus className="h-4 w-4" /> Add Staff</button>
          </div>
          <div className="card overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-brand-900/10 bg-ivory/70 text-[11px] font-bold uppercase dark:border-white/10 dark:bg-white/5">
                <tr><th className="px-4 py-3">Name</th><th className="px-4 py-3">Username</th><th className="px-4 py-3">Role</th></tr>
              </thead>
              <tbody className="divide-y divide-brand-900/10 dark:divide-white/10">
                {staff.map((u) => (
                  <tr key={u._id}>
                    <td className="px-4 py-3 font-semibold">{u.name}</td>
                    <td className="px-4 py-3 font-mono text-xs opacity-75">{u.username}</td>
                    <td className="px-4 py-3"><span className="rounded bg-brand-100 px-2 py-0.5 text-xs font-bold text-brand-900 dark:bg-white/10 dark:text-saffron-200">{u.role}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* AUDIT LOG TAB */}
      {tab === 'AUDIT' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-brand-900/10 bg-ivory/70 text-[11px] font-bold uppercase dark:border-white/10 dark:bg-white/5">
                <tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">Actor</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Summary</th></tr>
              </thead>
              <tbody className="divide-y divide-brand-900/10 dark:divide-white/10">
                {auditLogs.map((l) => (
                  <tr key={l._id}>
                    <td className="whitespace-nowrap px-4 py-2.5 opacity-60">{formatDateTime(l.createdAt)}</td>
                    <td className="px-4 py-2.5 font-semibold">{l.actorName} ({l.actorRole})</td>
                    <td className="px-4 py-2.5"><code className="rounded bg-brand-900/5 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-white/10">{l.action}</code></td>
                    <td className="px-4 py-2.5">{l.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Offline Settlement Modal */}
      {offlineOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#141f1b]">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-semibold">Settle Offline Payment</h3>
                <p className="text-xs opacity-60">{offlineOrder.orderCode} · {formatINR(offlineOrder.pricing.totalPaise)}</p>
              </div>
              <button onClick={() => setOfflineOrder(null)} className="rounded-lg p-1"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {(['CASH', 'OFFLINE_CARD', 'OFFLINE_UPI'] as const).map((m) => (
                  <button key={m} onClick={() => setOfflineMethod(m)} className={`rounded-xl border py-2 text-[11px] font-bold ${offlineMethod === m ? 'border-brand-800 bg-brand-50 dark:border-saffron-400 dark:bg-saffron-500/15' : 'border-brand-900/15 dark:border-white/10'}`}>
                    {m.replace('OFFLINE_', '')}
                  </button>
                ))}
              </div>
              <input value={receiptRef} onChange={(e) => setReceiptRef(e.target.value)} className="input-field" placeholder="Receipt / POS Ref (optional)" />
              <input value={offlineNote} onChange={(e) => setOfflineNote(e.target.value)} className="input-field" placeholder="Audit note (optional)" />
              <button disabled={busy} onClick={recordOfflinePayment} className="btn-primary w-full">Confirm Authorized Payment</button>
            </div>
          </div>
        </div>
      )}

      {/* Menu Item Modal */}
      {itemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#141f1b]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">{itemModal._id ? 'Edit Dish' : 'Add Dish'}</h3>
              <button onClick={() => setItemModal(null)}><X className="h-5 w-5" /></button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label-text">Name</label>
                <input value={itemModal.name || ''} onChange={(e) => setItemModal({ ...itemModal, name: e.target.value })} className="input-field" />
              </div>
              <div>
                <label className="label-text">Category</label>
                <select value={itemModal.categoryId || ''} onChange={(e) => setItemModal({ ...itemModal, categoryId: e.target.value })} className="input-field">
                  {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label-text">Price (INR ₹)</label>
                <input type="number" value={((itemModal.pricePaise || 0) / 100).toString()} onChange={(e) => setItemModal({ ...itemModal, pricePaise: Math.round(Number(e.target.value || 0) * 100) })} className="input-field" />
              </div>
              <div>
                <label className="label-text">Dietary</label>
                <select value={itemModal.dietary || 'VEG'} onChange={(e) => setItemModal({ ...itemModal, dietary: e.target.value as MenuItemInfo['dietary'] })} className="input-field">
                  <option value="VEG">VEG</option>
                  <option value="VEGAN">VEGAN</option>
                  <option value="EGG">EGG</option>
                  <option value="NON_VEG">NON_VEG</option>
                </select>
              </div>
              <div>
                <label className="label-text">Spice Level</label>
                <select value={itemModal.spiceLevel || 'NONE'} onChange={(e) => setItemModal({ ...itemModal, spiceLevel: e.target.value as MenuItemInfo['spiceLevel'] })} className="input-field">
                  <option value="NONE">NONE</option>
                  <option value="MILD">MILD</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HOT">HOT</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label-text">Description</label>
                <textarea rows={2} value={itemModal.description || ''} onChange={(e) => setItemModal({ ...itemModal, description: e.target.value })} className="input-field" />
              </div>
              <div className="sm:col-span-2">
                <label className="label-text">Food Image URL or Upload</label>
                <div className="flex gap-2">
                  <input value={itemModal.imageUrl || ''} onChange={(e) => setItemModal({ ...itemModal, imageUrl: e.target.value })} className="input-field flex-1" />
                  <label className="btn-secondary cursor-pointer text-xs">
                    <Upload className="h-3.5 w-3.5" /> {uploadingImage ? '…' : 'Upload'}
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                </div>
              </div>
            </div>
            <div className="mt-5 flex gap-2">
              <button onClick={saveMenuItem} className="btn-primary flex-1">Save Dish</button>
              <button onClick={() => setItemModal(null)} className="btn-secondary">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {invoiceOrder && (
        <InvoiceModal order={invoiceOrder} restaurant={restaurant} onClose={() => setInvoiceOrder(null)} />
      )}
      {qrOrder && (
        <PaymentModal
          order={qrOrder}
          onClose={() => setQrOrder(null)}
          onPaid={(updated) => {
            setOrders((prev) => prev.map((o) => (o._id === updated._id ? updated : o)));
            setQrOrder(null);
          }}
        />
      )}
    </StaffShell>
  );
}
