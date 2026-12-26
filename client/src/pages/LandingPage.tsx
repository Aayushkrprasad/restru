import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  QrCode,
  ChefHat,
  LayoutDashboard,
  ArrowRight,
  Sun,
  Moon,
  UtensilsCrossed,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useTheme } from '../context/ThemeContext';
import type { TableInfo } from '../types';

export function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const [restaurantName, setRestaurantName] = useState('TableFlow');
  const [tagline, setTagline] = useState('Smart QR Restaurant Ordering & Management');
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');

  useEffect(() => {
    apiFetch<{
      restaurant: { name: string; tagline: string } | null;
      tables: TableInfo[];
    }>('/api/public/demo-tables', { auth: false })
      .then((res) => {
        if (res.restaurant) {
          setRestaurantName(res.restaurant.name);
          setTagline(res.restaurant.tagline || tagline);
        }
        setTables(res.tables || []);
        setApiError('');
      })
      .catch((err) => {
        setApiError(
          err instanceof Error
            ? `Backend unreachable: ${err.message}`
            : 'Unable to reach backend server',
        );
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-ivory dark:bg-[#0c1411]">
      <header className="sticky top-0 z-30 border-b border-brand-900/10 bg-ivory/85 backdrop-blur-md dark:border-white/10 dark:bg-[#0c1411]/85">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-800 text-white dark:bg-saffron-500">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-xl font-semibold tracking-tight">TableFlow</span>
              <p className="text-[11px] font-medium text-brand-900/55 dark:text-white/50">
                {restaurantName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="rounded-xl border border-brand-900/15 p-2 text-brand-900/70 dark:border-white/15 dark:text-white/70"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link to="/staff/login" className="btn-primary text-xs sm:text-sm">
              Admin / Kitchen Login <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
          {/* Customer Tables */}
          <section className="lg:col-span-7">
            <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              {restaurantName}
            </h1>
            <p className="mt-2 text-sm text-brand-900/65 dark:text-white/60 sm:text-base">
              {tagline}
            </p>

            <div className="card mt-6 p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-semibold">
                  <QrCode className="h-5 w-5 text-saffron-500" />
                  Select a Table to Open Customer Panel
                </h2>
                <span className="rounded-full bg-brand-900/5 px-2.5 py-0.5 text-xs font-bold dark:bg-white/10">
                  {tables.length} Tables
                </span>
              </div>

              {loading ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="h-20 animate-pulse rounded-xl bg-brand-900/5 dark:bg-white/5" />
                  ))}
                </div>
              ) : apiError ? (
                <div className="rounded-xl border border-rose-500/30 bg-rose-50 p-4 text-xs text-rose-800 dark:bg-rose-950/35 dark:text-rose-200">
                  {apiError}. Start the backend server with <code>npm run dev:memory</code> inside{' '}
                  <code>server/</code>.
                </div>
              ) : tables.length === 0 ? (
                <div className="rounded-xl border border-dashed border-brand-900/20 bg-ivory/70 p-6 text-center dark:border-white/20 dark:bg-[#0e1714]">
                  <UtensilsCrossed className="mx-auto h-7 w-7 text-brand-900/35 dark:text-white/35" />
                  <p className="mt-2 text-sm font-semibold">No tables created yet</p>
                  <p className="mt-1 text-xs text-brand-900/60 dark:text-white/55">
                    Sign in to the Admin Dashboard to set your total table count, generate QR
                    codes, and upload your real menu items.
                  </p>
                  <Link to="/staff/login" className="btn-accent mt-4 inline-flex text-xs">
                    Open Admin Setup <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {tables.map((t) => (
                    <Link
                      key={t.qrToken}
                      to={`/t/${t.qrToken}`}
                      className="rounded-xl border border-brand-900/10 bg-ivory/70 p-3.5 transition hover:border-saffron-400 hover:bg-white dark:border-white/10 dark:bg-[#0e1714]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-lg font-semibold">
                          Table {t.tableNumber}
                        </span>
                        <span
                          className={`h-2 w-2 rounded-full ${
                            t.currentStatus === 'AVAILABLE'
                              ? 'bg-emerald-500'
                              : t.currentStatus === 'BILLING'
                                ? 'bg-amber-500'
                                : 'bg-sky-500'
                          }`}
                        />
                      </div>
                      <p className="mt-0.5 truncate text-xs opacity-60">{t.label || t.zone}</p>
                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <span className="inline-flex items-center gap-1 opacity-55">
                          <Users className="h-3 w-3" /> {t.capacity}
                        </span>
                        <span className="font-semibold text-saffron-600 dark:text-saffron-400">
                          Open →
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Staff Panels Card */}
          <section className="space-y-4 lg:col-span-5">
            <Link to="/staff/login" className="card block p-5 transition hover:border-brand-700/30 hover:shadow-card">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-800 dark:bg-white/10 dark:text-emerald-300">
                  <LayoutDashboard className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-semibold">Admin Dashboard</h3>
                  <p className="text-xs opacity-65">Tables, QR codes, menu, order approval &amp; billing</p>
                </div>
              </div>
              <p className="mt-3 rounded-lg bg-ivory px-3 py-1.5 font-mono text-[11px] dark:bg-[#0e1714]">
                Username: <strong>admin</strong> · Password: <strong>admin123</strong>
              </p>
            </Link>

            <Link to="/staff/login" className="card block p-5 transition hover:border-amber-500/40 hover:shadow-card">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                  <ChefHat className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-semibold">Kitchen Dashboard</h3>
                  <p className="text-xs opacity-65">Displays all Admin-approved orders live</p>
                </div>
              </div>
              <p className="mt-3 rounded-lg bg-ivory px-3 py-1.5 font-mono text-[11px] dark:bg-[#0e1714]">
                Username: <strong>kitchen</strong> · Password: <strong>kitchen123</strong>
              </p>
            </Link>
          </section>
        </div>
      </main>
    </div>
  );
}
