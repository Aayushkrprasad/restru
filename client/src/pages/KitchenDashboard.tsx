import { useCallback, useEffect, useState } from 'react';
import { ChefHat, Clock, Volume2, VolumeX, RefreshCw } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatTimeAgo, minutesSince, playOrderChime } from '../lib/format';
import { getSocket } from '../lib/socket';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StaffShell } from '../components/StaffShell';
import { DietaryBadge } from '../components/DietaryBadge';
import { KitchenStatusBadge } from '../components/StatusBadge';
import type { KitchenTicketInfo } from '../types';

export function KitchenDashboard() {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [tickets, setTickets] = useState<KitchenTicketInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [, setTick] = useState(0);

  const fetchTickets = useCallback(async () => {
    try {
      const res = await apiFetch<{ tickets: KitchenTicketInfo[] }>(
        '/api/staff/kitchen-tickets',
      );
      setTickets(res.tickets);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load approved orders', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchTickets();
    const timer = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(timer);
  }, [fetchTickets]);

  useEffect(() => {
    const socket = getSocket();
    if (token) socket.emit('join:staff', token);

    const onCreated = (payload: { ticket?: KitchenTicketInfo }) => {
      if (!payload.ticket) return;
      const t = payload.ticket;
      if (!['APPROVED', 'PREPARING', 'READY', 'SERVED'].includes(t.kitchenStatus)) return;
      setTickets((prev) => [t, ...prev.filter((x) => x.orderId !== t.orderId)]);
      if (soundEnabled) playOrderChime();
      showToast(`Approved Order ${t.orderCode} (Table ${t.tableNumber})`, 'success');
    };

    const onUpdated = (payload: { ticket?: KitchenTicketInfo }) => {
      if (!payload.ticket) return;
      const t = payload.ticket;
      setTickets((prev) => {
        const rest = prev.filter((x) => x.orderId !== t.orderId);
        if (['APPROVED', 'PREPARING', 'READY', 'SERVED'].includes(t.kitchenStatus)) {
          return [t, ...rest];
        }
        return rest;
      });
    };

    socket.on('kitchen_ticket:created', onCreated);
    socket.on('kitchen_ticket:updated', onUpdated);
    return () => {
      socket.off('kitchen_ticket:created', onCreated);
      socket.off('kitchen_ticket:updated', onUpdated);
    };
  }, [token, soundEnabled, showToast]);

  const activeTickets = tickets.filter((t) => t.kitchenStatus !== 'SERVED');
  const servedTickets = tickets.filter((t) => t.kitchenStatus === 'SERVED').slice(0, 12);

  return (
    <StaffShell
      title="Kitchen Dashboard"
      subtitle="Live display of all Admin-approved orders. Order status updates are controlled by Admin."
      actions={
        <>
          <button onClick={() => setSoundEnabled((s) => !s)} className="btn-secondary text-xs">
            {soundEnabled ? (
              <>
                <Volume2 className="h-4 w-4 text-emerald-600" /> Sound On
              </>
            ) : (
              <>
                <VolumeX className="h-4 w-4" /> Muted
              </>
            )}
          </button>
          <button onClick={fetchTickets} className="btn-secondary text-xs">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
        </>
      }
    >
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-52 animate-pulse rounded-2xl bg-white/60 dark:bg-white/5" />
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold">
                Approved Orders ({activeTickets.length})
              </h2>
            </div>

            {activeTickets.length === 0 ? (
              <div className="card py-14 text-center text-sm text-brand-900/55 dark:text-white/50">
                <ChefHat className="mx-auto mb-2 h-8 w-8 opacity-40" />
                Waiting for Admin to approve incoming orders. They will appear here automatically.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {activeTickets.map((t) => {
                  const mins = minutesSince(t.orderTime);
                  const urgent = mins >= 15;
                  return (
                    <article
                      key={t._id}
                      className={`card border-t-4 border-t-sky-500 p-4 ${
                        urgent ? 'ring-1 ring-rose-400/50' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="rounded-lg bg-brand-900 px-2.5 py-1 text-xs font-bold text-white dark:bg-saffron-500">
                            Table {t.tableNumber}
                          </span>
                          <span className="ml-2 font-bold">{t.orderCode}</span>
                        </div>
                        <KitchenStatusBadge status={t.kitchenStatus} />
                      </div>

                      <div className="mt-2 flex items-center gap-1.5 text-xs text-brand-900/55 dark:text-white/50">
                        <Clock className="h-3.5 w-3.5" /> {formatTimeAgo(t.orderTime)}
                      </div>

                      <ul className="mt-3 space-y-2 border-t border-brand-900/10 pt-3 dark:border-white/10">
                        {t.items.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-sm">
                            <span className="min-w-[1.6rem] rounded bg-brand-100 px-1.5 py-0.5 text-center text-xs font-bold text-brand-900 dark:bg-white/10 dark:text-white">
                              {item.qty}×
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <DietaryBadge dietary={item.dietary} />
                                <span className="font-semibold leading-tight">{item.name}</span>
                              </div>
                              {item.notes && (
                                <p className="mt-0.5 rounded bg-amber-100/80 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/35 dark:text-amber-200">
                                  Note: {item.notes}
                                </p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>

                      {t.customerNote && (
                        <p className="mt-3 rounded-lg bg-saffron-50 px-3 py-1.5 text-xs font-medium text-saffron-800 dark:bg-saffron-500/15 dark:text-saffron-200">
                          Special Instructions: {t.customerNote}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {servedTickets.length > 0 && (
            <section>
              <h2 className="mb-3 font-display text-lg font-semibold text-brand-900/75 dark:text-white/75">
                Recently Served ({servedTickets.length})
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {servedTickets.map((t) => (
                  <div key={t._id} className="card border-t-4 border-t-teal-500 p-3.5 opacity-85">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">
                        {t.orderCode} · T{t.tableNumber}
                      </span>
                      <KitchenStatusBadge status="SERVED" />
                    </div>
                    <p className="mt-1.5 text-xs opacity-70">
                      {t.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </StaffShell>
  );
}
