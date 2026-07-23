import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import SignUp from './pages/SignUp';
import Home from './pages/Home';
import Payers from './pages/Payers';
import PayerDetail from './pages/PayerDetail';
import UpdateDetail from './pages/UpdateDetail';
import Process from './pages/Process';
import Quality from './pages/Quality';
import FAQ from './pages/FAQ';
import Announcements from './pages/Announcements';
import Repository from './pages/Repository';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="spinner-wrap">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<SignUp />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Home />} />
        <Route path="payers" element={<Payers />} />
        <Route path="payers/:id" element={<PayerDetail />} />
        <Route path="updates/:id" element={<UpdateDetail />} />
        <Route path="process" element={<Process />} />
        <Route path="quality" element={<Quality />} />
        <Route path="faq" element={<FAQ />} />
        <Route path="announcements" element={<Announcements />} />
        <Route path="documents" element={<Repository />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
