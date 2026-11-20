import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Guard from "./components/Guard";
import AppShell from "./layout/AppShell";
import { ToastProvider } from "./ui/Toast";
import { ThemeProvider } from "./ui/ThemeProvider";

import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Analytics from "./pages/Analytics";
import AppUsers from "./pages/AppUsers";
import Accounts from "./pages/Accounts";
import Loyalty from "./pages/Loyalty";
import AppSales from "./pages/AppSales";
import Orders from "./pages/Orders";
import OrderDetails from "./pages/OrderDetails";
import Products from "./pages/Products";
import ProductDetail from "./pages/ProductDetail";
import Collections from "./pages/Collections";
import Wishlist from "./pages/Wishlist";
import Push from "./pages/Push";
import SystemSettings from "./pages/SystemSettings";
import NotFound from "./pages/NotFound";

export default function App() {
  return (
    <ThemeProvider>
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <Guard>
                <AppShell />
              </Guard>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="app-users" element={<AppUsers />} />
            <Route path="users" element={<Accounts />} />
            <Route path="loyalty" element={<Loyalty />} />
            {/* Legacy URL: the per-member table now lives in Loyalty → Members. */}
            <Route path="user-loyalty" element={<Navigate to="/loyalty?tab=members" replace />} />
            <Route path="app-sales" element={<AppSales />} />
            <Route path="orders" element={<Orders />} />
            <Route path="orders/:orderId" element={<OrderDetails />} />
            <Route path="products" element={<Products />} />
            <Route path="products/:productId" element={<ProductDetail />} />
            <Route path="collections" element={<Collections />} />
            <Route path="wishlist" element={<Wishlist />} />
            <Route path="push" element={<Push />} />
            <Route path="settings" element={<SystemSettings />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
    </ThemeProvider>
  );
}
