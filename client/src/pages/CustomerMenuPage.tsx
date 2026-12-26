import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Search,
  ShoppingBag,
  Plus,
  Minus,
  X,
  Clock,
  Flame,
  CreditCard,
  Utensils,
  AlertCircle,
  Loader2,
  Sun,
  Moon,
  ArrowRight,
  CheckCircle2,
  History,
} from 'lucide-react';
import { apiFetch, resolveMediaUrl } from '../lib/api';
import { formatINR, generateIdempotencyKey } from '../lib/format';
import { getSocket } from '../lib/socket';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { DietaryBadge } from '../components/DietaryBadge';
import { CustomerStatusBadge } from '../components/StatusBadge';
import type { CategoryInfo, MenuItemInfo, OrderInfo, RestaurantInfo, TableInfo } from '../types';

interface CartEntry {
  item: MenuItemInfo;
  qty: number;
  notes: string;
}

export function CustomerMenuPage() {
  const { qrToken } = useParams<{ qrToken: string }>();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [restaurant, setRestaurant] = useState<RestaurantInfo | null>(null);
  const [table, setTable] = useState<TableInfo | null>(null);
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemInfo[]>([]);
  const [activeOrders, setActiveOrders] = useState<OrderInfo[]>([]);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [dietFilter, setDietFilter] = useState<'ALL' | 'VEG' | 'VEGAN' | 'NON_VEG'>('ALL');

  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [customerNote, setCustomerNote] = useState('');
  const [paymentMode, setPaymentMode] = useState<'PAY_NOW' | 'PAY_AFTER'>('PAY_AFTER');
  const [placing, setPlacing] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey('ord'));

  const loadTableAndMenu = useCallback(async () => {
    if (!qrToken) return;
    try {
      const res = await apiFetch<{
        restaurant: RestaurantInfo;
        table: TableInfo;
        categories: CategoryInfo[];
        items: MenuItemInfo[];
        activeOrders: OrderInfo[];
      }>(`/api/public/tables/${qrToken}`, { auth: false });
      setRestaurant(res.restaurant);
      setTable(res.table);
      setCategories(res.categories);
      setMenuItems(res.items);
      setActiveOrders(res.activeOrders);
      if (
        !res.restaurant.paymentSettings.payAfterEatingEnabled &&
        res.restaurant.paymentSettings.payBeforeEatingEnabled
      ) {
        setPaymentMode('PAY_NOW');
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load table menu');
    } finally {
      setLoading(false);
    }
  }, [qrToken]);

  useEffect(() => {
    loadTableAndMenu();
  }, [loadTableAndMenu]);

  useEffect(() => {
    if (!qrToken) return;
    const socket = getSocket();
    socket.emit('join:table', qrToken);

    const onMenuUpdated = () => loadTableAndMenu();
    const onOrderEvent = (payload: { order?: OrderInfo }) => {
      if (!payload.order) return;
      setActiveOrders((prev) => {
        const filtered = prev.filter((o) => o._id !== payload.order!._id);
        if (['COMPLETED', 'REJECTED', 'CANCELLED'].includes(payload.order!.status)) {
          return filtered;
        }
        return [payload.order!, ...filtered];
      });
    };

    socket.on('menu:updated', onMenuUpdated);
    socket.on('order:created', onOrderEvent);
    socket.on('order:updated', onOrderEvent);
    socket.on('payment:updated', onOrderEvent);

    return () => {
      socket.off('menu:updated', onMenuUpdated);
      socket.off('order:created', onOrderEvent);
      socket.off('order:updated', onOrderEvent);
      socket.off('payment:updated', onOrderEvent);
    };
  }, [qrToken, loadTableAndMenu]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (selectedCategory !== 'ALL' && item.categoryId !== selectedCategory) return false;
      if (dietFilter === 'VEG' && item.dietary !== 'VEG' && item.dietary !== 'VEGAN') return false;
      if (dietFilter === 'VEGAN' && item.dietary !== 'VEGAN') return false;
      if (dietFilter === 'NON_VEG' && item.dietary !== 'NON_VEG') return false;
      if (q) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.allergens.some((a) => a.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [menuItems, selectedCategory, dietFilter, search]);

  const cartEntries = useMemo(() => Object.values(cart), [cart]);
  const cartCount = useMemo(() => cartEntries.reduce((s, e) => s + e.qty, 0), [cartEntries]);
  const subtotalPaise = useMemo(
    () => cartEntries.reduce((s, e) => s + e.item.pricePaise * e.qty, 0),
    [cartEntries],
  );
  const cgstPaise = Math.round((subtotalPaise * (restaurant?.taxRates.cgstPercent || 0)) / 100);
  const sgstPaise = Math.round((subtotalPaise * (restaurant?.taxRates.sgstPercent || 0)) / 100);
  const serviceChargePaise = Math.round(
    (subtotalPaise * (restaurant?.taxRates.serviceChargePercent || 0)) / 100,
  );
  const totalPaise = subtotalPaise + cgstPaise + sgstPaise + serviceChargePaise;

  const updateQty = (item: MenuItemInfo, delta: number) => {
    setCart((prev) => {
      const existing = prev[item._id];
      const nextQty = (existing?.qty || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[item._id];
        return copy;
      }
      return {
        ...prev,
        [item._id]: { item, qty: Math.min(nextQty, 50), notes: existing?.notes || '' },
      };
    });
  };

  const updateItemNote = (itemId: string, notes: string) => {
    setCart((prev) => {
      if (!prev[itemId]) return prev;
      return { ...prev, [itemId]: { ...prev[itemId], notes } };
    });
  };

  const handlePlaceOrder = async () => {
    if (!qrToken || cartEntries.length === 0) return;
    setPlacing(true);
    try {
      const res = await apiFetch<{ order: OrderInfo }>('/api/public/orders', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({
          tableToken: qrToken,
          idempotencyKey,
          paymentMode,
          customerNote,
          items: cartEntries.map((c) => ({
            menuItemId: c.item._id,
            qty: c.qty,
            notes: c.notes,
          })),
        }),
      });

      setCart({});
      setCustomerNote('');
      setCartOpen(false);
      setIdempotencyKey(generateIdempotencyKey('ord'));
      showToast(
        paymentMode === 'PAY_NOW'
          ? `Order ${res.order.orderCode} created — complete payment now!`
          : `Order ${res.order.orderCode} sent to Admin & Kitchen!`,
        'success',
      );
      navigate(`/orders/${res.order._id}?token=${res.order.accessToken}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to place order', 'error');
    } finally {
      setPlacing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-ivory dark:bg-[#0c1411]">
        <Loader2 className="h-8 w-8 animate-spin text-saffron-500" />
        <p className="mt-3 text-sm font-medium text-brand-900/65 dark:text-white/60">
          Verifying table QR &amp; loading menu…
        </p>
      </div>
    );
  }

  if (error || !restaurant || !table) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory p-6 dark:bg-[#0c1411]">
        <div className="card max-w-md p-6 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="mt-3 font-display text-2xl font-semibold">Invalid Table QR</h1>
          <p className="mt-2 text-sm text-brand-900/65 dark:text-white/60">
            {error || 'This table QR code is not active.'}
          </p>
          <Link to="/" className="btn-primary mt-5 inline-flex">
            Back to TableFlow Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ivory pb-28 dark:bg-[#0c1411]">
      <header className="sticky top-0 z-30 border-b border-brand-900/10 bg-white/95 backdrop-blur-md dark:border-white/10 dark:bg-[#111b17]/95">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-semibold leading-tight sm:text-xl">
              {restaurant.name}
            </h1>
            <div className="mt-0.5 flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-800 px-2 py-0.5 font-semibold text-white dark:bg-saffron-500">
                Table {table.tableNumber}
              </span>
              <span className="truncate text-brand-900/55 dark:text-white/50">
                {table.label || table.zone}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to={`/t/${qrToken}/history`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-900/15 bg-ivory px-3 py-2 text-xs font-semibold text-brand-900 transition hover:bg-white dark:border-white/15 dark:bg-white/5 dark:text-white"
            >
              <History className="h-3.5 w-3.5 text-saffron-500" />
              <span>History</span>
            </Link>
            <button
              onClick={toggleTheme}
              className="rounded-xl border border-brand-900/10 p-2 text-brand-900/70 dark:border-white/10 dark:text-white/70"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 pt-4">
        {activeOrders.length > 0 && (
          <div className="mb-4 space-y-2">
            {activeOrders.map((ord) => (
              <Link
                key={ord._id}
                to={`/orders/${ord._id}?token=${ord.accessToken}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-50/90 px-4 py-3 text-sm transition hover:bg-emerald-100/80 dark:border-emerald-500/25 dark:bg-emerald-950/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <CustomerStatusBadge
                    status={ord.customerDisplayStatus || 'PENDING_APPROVAL'}
                    pulse
                  />
                  <div className="truncate">
                    <span className="font-bold text-brand-950 dark:text-white">
                      {ord.orderCode}
                    </span>
                    <span className="ml-2 text-xs text-brand-900/65 dark:text-white/60">
                      {formatINR(ord.pricing.totalPaise)}
                    </span>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  Track / Pay <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>
        )}

        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-900/40 dark:text-white/40" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes, ingredients or allergens…"
              className="input-field pl-10"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {(['ALL', 'VEG', 'VEGAN', 'NON_VEG'] as const).map((id) => (
              <button
                key={id}
                onClick={() => setDietFilter(id)}
                className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                  dietFilter === id
                    ? 'bg-brand-800 text-white dark:bg-saffron-500'
                    : 'border border-brand-900/15 bg-white text-brand-900/70 dark:border-white/10 dark:bg-[#141f1b] dark:text-white/70'
                }`}
              >
                {id === 'ALL' ? 'All' : id === 'NON_VEG' ? 'Non-Veg' : id[0] + id.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setSelectedCategory('ALL')}
            className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              selectedCategory === 'ALL'
                ? 'bg-saffron-500 text-white shadow-sm'
                : 'bg-white text-brand-900/70 hover:bg-brand-50 dark:bg-[#141f1b] dark:text-white/70'
            }`}
          >
            All Dishes ({menuItems.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat._id}
              onClick={() => setSelectedCategory(cat._id)}
              className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                selectedCategory === cat._id
                  ? 'bg-saffron-500 text-white shadow-sm'
                  : 'bg-white text-brand-900/70 hover:bg-brand-50 dark:bg-[#141f1b] dark:text-white/70'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {filteredItems.length === 0 ? (
          <div className="card py-14 text-center">
            <Utensils className="mx-auto h-8 w-8 text-brand-900/30 dark:text-white/30" />
            <p className="mt-3 text-sm font-semibold">
              {menuItems.length === 0
                ? 'Menu is being updated by the restaurant'
                : 'No dishes match your filter.'}
            </p>
            <p className="mt-1 text-xs text-brand-900/55 dark:text-white/50">
              {menuItems.length === 0
                ? 'Once the Admin adds categories and dishes, they will appear here automatically.'
                : 'Try clearing your search or switching category.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {filteredItems.map((item) => {
              const inCart = cart[item._id];
              return (
                <article
                  key={item._id}
                  className={`card flex overflow-hidden transition ${
                    !item.available ? 'opacity-65 grayscale-[0.4]' : 'hover:shadow-card'
                  }`}
                >
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <DietaryBadge dietary={item.dietary} />
                        {item.featured && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                            Popular
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 font-semibold leading-snug text-brand-950 dark:text-white">
                        {item.name}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-brand-900/60 dark:text-white/55">
                        {item.description}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-brand-900/50 dark:text-white/45">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {item.prepTimeMins}m
                        </span>
                        {item.spiceLevel !== 'NONE' && (
                          <span className="inline-flex items-center gap-0.5 text-saffron-600 dark:text-saffron-400">
                            <Flame className="h-3 w-3" /> {item.spiceLevel}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-base font-bold">{formatINR(item.pricePaise)}</span>
                      {!item.available ? (
                        <span className="rounded-lg bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                          Sold Out
                        </span>
                      ) : inCart ? (
                        <div className="inline-flex items-center gap-2 rounded-xl bg-brand-800 px-1.5 py-1 text-white dark:bg-saffron-500">
                          <button onClick={() => updateQty(item, -1)} className="rounded-lg p-1 hover:bg-white/15">
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[1.25rem] text-center text-xs font-bold">
                            {inCart.qty}
                          </span>
                          <button onClick={() => updateQty(item, 1)} className="rounded-lg p-1 hover:bg-white/15">
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => updateQty(item, 1)}
                          className="inline-flex items-center gap-1 rounded-xl border border-brand-800/20 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 transition hover:bg-brand-800 hover:text-white dark:border-saffron-400/30 dark:bg-saffron-500/15 dark:text-saffron-200 dark:hover:bg-saffron-500 dark:hover:text-white"
                        >
                          <Plus className="h-3.5 w-3.5" /> ADD
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="relative w-28 shrink-0 bg-brand-900/5 sm:w-32">
                    {item.imageUrl ? (
                      <img
                        src={resolveMediaUrl(item.imageUrl)}
                        alt={item.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-brand-900/25">
                        <Utensils className="h-7 w-7" />
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-4">
          <div className="mx-auto max-w-4xl">
            <button
              onClick={() => setCartOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-brand-900 px-5 py-3.5 text-white shadow-2xl transition hover:bg-brand-800 dark:bg-saffron-500 dark:hover:bg-saffron-600"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                  <ShoppingBag className="h-4 w-4" />
                </span>
                <div className="text-left">
                  <p className="text-sm font-bold">
                    {cartCount} {cartCount === 1 ? 'item' : 'items'} in cart
                  </p>
                  <p className="text-xs text-white/75">
                    Est. total {formatINR(totalPaise)} incl. taxes
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-sm font-bold">
                Review &amp; Order <ArrowRight className="h-4 w-4" />
              </span>
            </button>
          </div>
        </div>
      )}

      {cartOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl bg-white text-brand-950 shadow-2xl dark:bg-[#141f1b] dark:text-white sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-brand-900/10 px-5 py-4 dark:border-white/10">
              <div>
                <h2 className="font-display text-xl font-semibold">Your Table Order</h2>
                <p className="text-xs text-brand-900/60 dark:text-white/55">
                  Table {table.tableNumber} · Instant dispatch to Admin &amp; Kitchen
                </p>
              </div>
              <button onClick={() => setCartOpen(false)} className="rounded-lg p-1.5">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {cartEntries.map(({ item, qty, notes }) => (
                <div
                  key={item._id}
                  className="rounded-xl border border-brand-900/10 bg-ivory/60 p-3 dark:border-white/10 dark:bg-[#0e1714]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <DietaryBadge dietary={item.dietary} />
                      <span className="truncate text-sm font-semibold">{item.name}</span>
                    </div>
                    <span className="text-sm font-bold">{formatINR(item.pricePaise * qty)}</span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => updateItemNote(item._id, e.target.value)}
                      placeholder="Special instructions (e.g. less spicy)"
                      className="flex-1 rounded-lg border border-brand-900/10 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-black/25"
                    />
                    <div className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-brand-800 px-1.5 py-1 text-white dark:bg-saffron-500">
                      <button onClick={() => updateQty(item, -1)} className="p-0.5">
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-[1rem] text-center text-xs font-bold">{qty}</span>
                      <button onClick={() => updateQty(item, 1)} className="p-0.5">
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              <div>
                <label className="label-text">Overall Kitchen Instructions (Optional)</label>
                <textarea
                  rows={2}
                  value={customerNote}
                  onChange={(e) => setCustomerNote(e.target.value)}
                  placeholder="Allergies, spice preference, serving note…"
                  className="input-field resize-none"
                />
              </div>

              <div>
                <label className="label-text">Choose Payment Option</label>
                <div className="grid grid-cols-2 gap-2.5">
                  {restaurant.paymentSettings.payBeforeEatingEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMode('PAY_NOW')}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                        paymentMode === 'PAY_NOW'
                          ? 'border-brand-800 bg-brand-50 dark:border-saffron-400 dark:bg-saffron-500/15'
                          : 'border-brand-900/15 dark:border-white/10'
                      }`}
                    >
                      <CreditCard className="h-4 w-4 text-saffron-500" />
                      <span className="mt-1.5 text-sm font-bold">Pay Now</span>
                      <span className="text-[11px] text-brand-900/60 dark:text-white/55">
                        Pay before preparation
                      </span>
                    </button>
                  )}
                  {restaurant.paymentSettings.payAfterEatingEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMode('PAY_AFTER')}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                        paymentMode === 'PAY_AFTER'
                          ? 'border-brand-800 bg-brand-50 dark:border-saffron-400 dark:bg-saffron-500/15'
                          : 'border-brand-900/15 dark:border-white/10'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span className="mt-1.5 text-sm font-bold">Pay After Eating</span>
                      <span className="text-[11px] text-brand-900/60 dark:text-white/55">
                        Pay once food is served
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl bg-ivory p-3.5 text-xs dark:bg-[#0e1714]">
                <div className="flex justify-between">
                  <span className="text-brand-900/65 dark:text-white/60">Item Subtotal</span>
                  <span className="font-semibold">{formatINR(subtotalPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-brand-900/65 dark:text-white/60">
                    CGST ({restaurant.taxRates.cgstPercent}%) + SGST ({restaurant.taxRates.sgstPercent}%)
                  </span>
                  <span>{formatINR(cgstPaise + sgstPaise)}</span>
                </div>
                {restaurant.taxRates.serviceChargePercent > 0 && (
                  <div className="flex justify-between">
                    <span className="text-brand-900/65 dark:text-white/60">
                      Service Charge ({restaurant.taxRates.serviceChargePercent}%)
                    </span>
                    <span>{formatINR(serviceChargePaise)}</span>
                  </div>
                )}
                <div className="mt-2 flex justify-between border-t border-brand-900/10 pt-2 text-sm font-bold dark:border-white/10">
                  <span>Total Payable</span>
                  <span>{formatINR(totalPaise)}</span>
                </div>
              </div>
            </div>

            <div className="border-t border-brand-900/10 p-4 dark:border-white/10">
              <button
                disabled={placing}
                onClick={handlePlaceOrder}
                className="btn-accent w-full py-3.5 text-sm font-bold"
              >
                {placing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingBag className="h-4 w-4" />}
                Place Order · {formatINR(totalPaise)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
