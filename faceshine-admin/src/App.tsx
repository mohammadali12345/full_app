import { lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Guard from "./components/Guard";
import AppShell from "./layout/AppShell";
import { ToastProvider } from "./ui/Toast";
import { ThemeProvider } from "./ui/ThemeProvider";

import Login from "./pages/Login";

// Login ships in the main bundle (first screen); each admin page loads on first visit, so charts
// (recharts) are only downloaded after sign-in.
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Analytics = lazy(() => import("./pages/Analytics"));
const AppUsers = lazy(() => import("./pages/AppUsers"));
const Accounts = lazy(() => import("./pages/Accounts"));
const Loyalty = lazy(() => import("./pages/Loyalty"));
const AppSales = lazy(() => import("./pages/AppSales"));
const Orders = lazy(() => import("./pages/Orders"));
const OrderDetails = lazy(() => import("./pages/OrderDetails"));
const Products = lazy(() => import("./pages/Products"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const Collections = lazy(() => import("./pages/Collections"));
const Wishlist = lazy(() => import("./pages/Wishlist"));
const Push = lazy(() => import("./pages/Push"));
const SystemSettings = lazy(() => import("./pages/SystemSettings"));
const NotFound = lazy(() => import("./pages/NotFound"));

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
