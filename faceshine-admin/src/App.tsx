// src/App.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Outlet, useLocation, useNavigate } from "react-router-dom";

import Sidebar from "./components/Sidebar";
import MobileNavDrawer from "./components/MobileNavDrawer";
import Guard from "./components/Guard";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Users from "./pages/Users";
import UserLoyalty from "./pages/UserLoyalty";
import Orders from "./pages/Orders";
import OrderDetails from "./pages/OrderDetails";
import Products from "./pages/Products";
import ProductEdit from "./pages/ProductEdit";
import Wishlist from "./pages/Wishlist";
import Loyalty from "./pages/Loyalty";
import Push from "./pages/Push";
import Analytics from "./pages/Analytics";
import SettingsPage from "./pages/Settings";
import Collections from "./pages/Collections";
import AppUsers from "./pages/AppUsers";
import AppSales from "./pages/AppSales";
import { TOKEN_KEY } from "./api/client";

function Layout() {
  const nav = useNavigate();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const mobileNavWasOpenRef = useRef(false);

  const closeMobileNav = useCallback(() => {
    setMobileNavOpen(false);
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (mobileNavWasOpenRef.current && !mobileNavOpen) {
      menuBtnRef.current?.focus();
    }
    mobileNavWasOpenRef.current = mobileNavOpen;
  }, [mobileNavOpen]);

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem("role");
    nav("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-gray-50 overflow-x-hidden">
      <Sidebar />
      <MobileNavDrawer open={mobileNavOpen} onClose={closeMobileNav} />

      <div className="lg:ml-64 min-w-0">
        <header className="sticky top-0 z-40 bg-white border-b border-gray-200 px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                ref={menuBtnRef}
                type="button"
                className="lg:hidden shrink-0 p-2 rounded-lg text-gray-700 hover:bg-gray-100 min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Open navigation menu"
                aria-expanded={mobileNavOpen}
                aria-controls="admin-mobile-nav"
                onClick={() => setMobileNavOpen(true)}
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              <h1 className="text-lg sm:text-xl font-semibold text-gray-900 truncate">
                FaceShine Admin
              </h1>
            </div>
            <button
              type="button"
              onClick={logout}
              className="shrink-0 bg-gray-100 hover:bg-gray-200 px-3 sm:px-4 py-2.5 min-h-[44px] rounded-lg text-sm font-medium text-gray-700 transition-colors"
            >
              Logout
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 max-w-[100vw] min-w-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <Guard>
              <Layout />
            </Guard>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="users" element={<Users />} />
          <Route path="app-users" element={<AppUsers />} />
          <Route path="app-sales" element={<AppSales />} />
          <Route path="user-loyalty" element={<UserLoyalty />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:orderId" element={<OrderDetails />} />
          <Route path="products" element={<Products />} />
          <Route path="products/:productId" element={<ProductEdit />} />
          <Route path="collections" element={<Collections />} />
          <Route path="wishlist" element={<Wishlist />} />
          <Route path="loyalty" element={<Loyalty />} />
          <Route path="push" element={<Push />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
