import { lazy } from "react";
import { Routes, Route } from "react-router-dom";
import ScrollToTop from "./components/ScrollToTop";
import RootLayout from "./layout/RootLayout";
import LangRedirect from "./layout/LangRedirect";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import AdminAreaLayout from "./layout/AdminAreaLayout";
import AdminShell from "./layout/AdminShell";
import AdminProtectedRoute from "./components/admin/AdminProtectedRoute";

// Every page is lazy-loaded. The Suspense boundary that covers this lazy
// loading lives in each layout (RootLayout.jsx / AdminAreaLayout.jsx /
// AdminShell.jsx), wrapping just their own <Outlet> — not here — so a page
// chunk loading in doesn't make the persistent chrome (Navbar/Footer, the
// admin sidebar) flicker away. Two direct wins from lazy-loading itself:
// the ~700 kB single bundle this app used to ship splits into per-route
// chunks, and — since nothing here statically imports the admin pages —
// every admin page/component (AdminProductFormPage, its size/color
// managers, etc.) ends up in admin-only chunks a storefront visitor never
// downloads.
const HomePage = lazy(() => import("./pages/HomePage"));
const ShopPage = lazy(() => import("./pages/ShopPage"));
const CategoryPage = lazy(() => import("./pages/CategoryPage"));
const ProductDetailsPage = lazy(() => import("./pages/ProductDetailsPage"));
const CartPage = lazy(() => import("./pages/CartPage"));
const AboutPage = lazy(() => import("./pages/AboutPage"));
const ContactPage = lazy(() => import("./pages/ContactPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const RegisterPage = lazy(() => import("./pages/RegisterPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage"));
const OrderSuccessPage = lazy(() => import("./pages/OrderSuccessPage"));
const OrdersListPage = lazy(() => import("./pages/OrdersListPage"));
const OrderDetailPage = lazy(() => import("./pages/OrderDetailPage"));
const TrackOrderPage = lazy(() => import("./pages/TrackOrderPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

const AdminLoginPage = lazy(() => import("./pages/admin/AdminLoginPage"));
const AdminDashboardPage = lazy(() => import("./pages/admin/AdminDashboardPage"));
const AdminOrdersPage = lazy(() => import("./pages/admin/AdminOrdersPage"));
const AdminOrderDetailPage = lazy(() => import("./pages/admin/AdminOrderDetailPage"));
const AdminProductsPage = lazy(() => import("./pages/admin/AdminProductsPage"));
const AdminProductFormPage = lazy(() => import("./pages/admin/AdminProductFormPage"));
const AdminCategoriesPage = lazy(() => import("./pages/admin/AdminCategoriesPage"));
const AdminCustomersPage = lazy(() => import("./pages/admin/AdminCustomersPage"));

/**
 * "/" and any unmatched path redirect to the visitor's language (or the
 * default). Everything else lives under "/:lang" so English and Arabic are
 * real, bookmarkable routes rather than a client-side-only toggle.
 */
export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<LangRedirect />} />
        <Route path="/:lang" element={<RootLayout />}>
          <Route index element={<HomePage />} />
          <Route path="shop" element={<ShopPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="product/:categorySlug" element={<CategoryPage />} />
          <Route path="product/:categorySlug/:productSlug" element={<ProductDetailsPage />} />
          <Route path="about-us" element={<AboutPage />} />
          <Route path="contact-us" element={<ContactPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route
            path="account"
            element={
              <ProtectedRoute>
                <AccountPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="account/orders"
            element={
              <ProtectedRoute>
                <OrdersListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="account/orders/:orderId"
            element={
              <ProtectedRoute>
                <OrderDetailPage />
              </ProtectedRoute>
            }
          />
          {/* Checkout is intentionally NOT behind ProtectedRoute — guest
              checkout is supported (see create_order()'s guest path). A
              signed-in visitor still gets their session's email prefilled;
              a signed-out one is asked for it in the form itself. */}
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="order-success" element={<OrderSuccessPage />} />
          <Route path="track-order" element={<TrackOrderPage />} />
          {/* Any unmatched path under a valid language prefix — e.g. a
              stale/hand-typed URL — gets a real not-found page instead of
              silently falling through to the top-level "*" redirect below. */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Admin routes sit beside RootLayout, not inside it, so the
            storefront Navbar/Footer never renders for /admin — including the
            login page (AdminAreaLayout only validates :lang, no chrome). */}
        <Route path="/:lang/admin" element={<AdminAreaLayout />}>
          <Route path="login" element={<AdminLoginPage />} />
          <Route
            element={
              <AdminProtectedRoute>
                <AdminShell />
              </AdminProtectedRoute>
            }
          >
            <Route index element={<AdminDashboardPage />} />
            <Route path="orders" element={<AdminOrdersPage />} />
            <Route path="orders/:orderId" element={<AdminOrderDetailPage />} />
            <Route path="products" element={<AdminProductsPage />} />
            <Route path="products/new" element={<AdminProductFormPage />} />
            <Route path="products/:productId/edit" element={<AdminProductFormPage />} />
            <Route path="categories" element={<AdminCategoriesPage />} />
            <Route path="customers" element={<AdminCustomersPage />} />
          </Route>
        </Route>

        <Route path="*" element={<LangRedirect />} />
      </Routes>
    </>
  );
}
