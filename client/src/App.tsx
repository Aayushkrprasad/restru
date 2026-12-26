import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { LandingPage } from './pages/LandingPage';
import { CustomerMenuPage } from './pages/CustomerMenuPage';
import { CustomerHistoryPage } from './pages/CustomerHistoryPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { StaffLoginPage } from './pages/StaffLoginPage';
import { KitchenDashboard } from './pages/KitchenDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import type { StaffRole } from './types';

function ProtectedRoute({ roles, children }: { roles: StaffRole[]; children: JSX.Element }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory dark:bg-[#0c1411]">
        <Loader2 className="h-7 w-7 animate-spin text-saffron-500" />
      </div>
    );
  }
  if (!user) return <Navigate to="/staff/login" replace />;
  if (!roles.includes(user.role)) {
    return <Navigate to={user.role === 'KITCHEN' ? '/kitchen' : '/admin'} replace />;
  }
  return children;
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* Panel 1: Customer Panel */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/t/:qrToken" element={<CustomerMenuPage />} />
              <Route path="/t/:qrToken/history" element={<CustomerHistoryPage />} />
              <Route path="/orders/:orderId" element={<OrderTrackingPage />} />

              {/* Staff Login */}
              <Route path="/staff/login" element={<StaffLoginPage />} />

              {/* Panel 2: Admin / Billing Panel */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute roles={['ADMIN']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />

              {/* Panel 3: Kitchen Panel */}
              <Route
                path="/kitchen"
                element={
                  <ProtectedRoute roles={['KITCHEN', 'ADMIN']}>
                    <KitchenDashboard />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
export default App;
