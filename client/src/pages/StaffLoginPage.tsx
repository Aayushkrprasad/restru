import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UtensilsCrossed, Loader2, ChefHat, LayoutDashboard, ArrowLeft, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const DEMO_ACCOUNTS = [
  { role: 'ADMIN', label: 'Admin Dashboard', username: 'admin', password: 'admin123', icon: LayoutDashboard },
  { role: 'KITCHEN', label: 'Kitchen Dashboard', username: 'kitchen', password: 'kitchen123', icon: ChefHat },
];

export function StaffLoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(username, password);
      showToast(`Signed in as ${user.username} (${user.role})`, 'success');
      navigate(user.role === 'KITCHEN' ? '/kitchen' : '/admin');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed. Check your backend server.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-ivory p-4 dark:bg-[#0c1411]">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-900/65 hover:text-brand-900 dark:text-white/55 dark:hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
      </Link>

      <div className="card w-full max-w-md p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-800 text-white dark:bg-saffron-500">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold">Staff Login</h1>
            <p className="text-xs text-brand-900/60 dark:text-white/55">
              Sign in with your Admin or Kitchen username
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="label-text">Username</label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin or kitchen"
              className="input-field"
            />
          </div>
          <div>
            <label className="label-text">Password</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="input-field"
            />
          </div>
          <button disabled={submitting} type="submit" className="btn-primary w-full py-3">
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign In
          </button>
        </form>

        <div className="mt-6 border-t border-brand-900/10 pt-5 dark:border-white/10">
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-brand-900/50 dark:text-white/45">
            Demo Credentials (click to fill)
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((d) => {
              const Icon = d.icon;
              return (
                <button
                  key={d.role}
                  type="button"
                  onClick={() => {
                    setUsername(d.username);
                    setPassword(d.password);
                    setError('');
                  }}
                  className="flex flex-col items-start gap-1 rounded-xl border border-brand-900/10 bg-ivory/70 p-3 text-left text-xs transition hover:border-saffron-400 hover:bg-white dark:border-white/10 dark:bg-[#0e1714]"
                >
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    <Icon className="h-3.5 w-3.5 text-saffron-500" />
                    {d.label}
                  </span>
                  <span className="font-mono text-[10px] opacity-70">
                    {d.username} / {d.password}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
