import { type ReactNode, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChefHat,
  LayoutDashboard,
  LogOut,
  Sun,
  Moon,
  Wifi,
  WifiOff,
  Home,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getSocket } from '../lib/socket';
import type { StaffRole } from '../types';

// Strictly 2 authenticated staff panels (3 total with public Customer Panel!)
const NAV_ITEMS: Array<{ to: string; label: string; icon: typeof ChefHat; roles: StaffRole[] }> = [
  { to: '/admin', label: 'Admin / Billing', icon: LayoutDashboard, roles: ['ADMIN'] },
  { to: '/kitchen', label: 'Kitchen Panel', icon: ChefHat, roles: ['KITCHEN', 'ADMIN'] },
];

export function StaffShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { user, restaurant, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [connected, setConnected] = useState(getSocket().connected);

  useEffect(() => {
    const socket = getSocket();
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  const visibleNav = NAV_ITEMS.filter((item) => user && item.roles.includes(user.role));

  return (
    <div className="min-h-screen bg-ivory dark:bg-[#0c1411]">
      <header className="no-print sticky top-0 z-40 border-b border-brand-900/10 bg-white/90 backdrop-blur-md dark:border-white/10 dark:bg-[#111b17]/90">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-800 text-white shadow-sm dark:bg-saffron-500"
              title="Back to TableFlow Home"
            >
              <UtensilsCrossed className="h-5 w-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-lg font-semibold leading-none tracking-tight">
                  TableFlow
                </span>
                <span className="rounded-md bg-brand-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-800 dark:bg-white/10 dark:text-saffron-200">
                  {user?.role === 'ADMIN' ? 'ADMIN / BILLING' : 'KITCHEN'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-brand-900/60 dark:text-white/55">
                {restaurant?.name || 'Smart Restaurant'}
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1 rounded-xl bg-brand-900/5 p-1 dark:bg-white/5">
            {visibleNav.map((item) => {
              const active = location.pathname.startsWith(item.to);
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'bg-white text-brand-900 shadow-sm dark:bg-brand-700 dark:text-white'
                      : 'text-brand-900/65 hover:text-brand-950 dark:text-white/60 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <span
              className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${
                connected
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                  : 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300'
              }`}
            >
              {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {connected ? 'Live Sync' : 'Reconnecting'}
            </span>

            <button
              onClick={toggleTheme}
              className="rounded-xl border border-brand-900/10 p-2 text-brand-900/70 transition hover:bg-brand-50 dark:border-white/10 dark:text-white/70 dark:hover:bg-white/10"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Link
              to="/"
              className="hidden rounded-xl border border-brand-900/10 p-2 text-brand-900/70 transition hover:bg-brand-50 dark:border-white/10 dark:text-white/70 dark:hover:bg-white/10 sm:inline-flex"
              title="Customer QR Simulator"
            >
              <Home className="h-4 w-4" />
            </Link>

            <button
              onClick={async () => {
                await logout();
                navigate('/staff/login');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-900/10 px-3 py-2 text-xs font-semibold text-brand-900/80 transition hover:bg-rose-50 hover:text-rose-700 dark:border-white/10 dark:text-white/75 dark:hover:bg-rose-900/30 dark:hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{user?.name.split(' ')[0]}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 text-sm text-brand-900/60 dark:text-white/55">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
        {children}
      </main>
    </div>
  );
}
