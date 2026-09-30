// src/App.tsx
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Outlet, useLocation, useNavigate } from "react-router-dom";

import Sidebar from "./components/Sidebar";
import Guard from "./components/Guard";

// your existing pages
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

// -------------------
// Layout with sidebar - Clean Design
// -------------------
function Layout() {
  const nav = useNavigate();
  const location = useLocation();

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem("role");
    nav("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Clean sidebar */}
      <Sidebar />

      {/* Main content area */}
      <div className="md:ml-64">
        {/* Top navigation bar */}
        <header className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-semibold text-gray-900">
                FaceShine Admin
              </h1>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={logout}
                className="bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-lg text-sm font-medium text-gray-700 transition-colors"
              >
                Logout
              </button>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="p-6">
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

// -------------------
// App with routes
// -------------------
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
          {/* Dashboard */}
          <Route index element={<Dashboard />} />

          {/* Users & Loyalty */}
          <Route path="users" element={<Users />} />
          <Route path="app-users" element={<AppUsers />} />
          <Route path="app-sales" element={<AppSales />} />
          <Route path="user-loyalty" element={<UserLoyalty />} />

          {/* Orders */}
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:orderId" element={<OrderDetails />} />

          {/* Products */}
          <Route path="products" element={<Products />} />
          <Route path="products/:productId" element={<ProductEdit />} />

          {/* Collections */}
          <Route path="collections" element={<Collections />} />

          {/* Wishlist */}
          <Route path="wishlist" element={<Wishlist />} />

          {/* Loyalty */}
          <Route path="loyalty" element={<Loyalty />} />

          {/* Push Center */}
          <Route path="push" element={<Push />} />

          {/* Analytics */}
          <Route path="analytics" element={<Analytics />} />

          {/* Settings */}
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
