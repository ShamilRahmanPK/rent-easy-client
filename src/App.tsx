import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import { AdminLayout, FinanceLayout, HomeLayout, Layout, MoneyLayout, OwnerLayout } from "./components/Layout";
import { RequireAuth } from "./components/RequireAuth";
import { Empty, Spinner } from "./components/ui";
import Account from "./pages/Account";
import ForgotPassword from "./pages/ForgotPassword";
import ListingDetail from "./pages/ListingDetail";
import Home from "./pages/Home";
import Listings from "./pages/Listings";
import Login from "./pages/Login";
import MyRequests from "./pages/MyRequests";
import MyHome from "./pages/MyHome";
import OwnerDashboard from "./pages/owner/OwnerDashboard";
import More from "./pages/admin/More";
import CaseDetail from "./pages/cases/CaseDetail";
import Saved from "./pages/Saved";
import LeasePage from "./pages/leases/LeasePage";
import MaintenanceDetail from "./pages/maintenance/MaintenanceDetail";
import MaintenanceList from "./pages/maintenance/MaintenanceList";
import OwnerRequests from "./pages/owner/OwnerRequests";
import OwnerTenants from "./pages/owner/OwnerTenants";
import Notifications from "./pages/Notifications";
import PropertyManage from "./pages/PropertyManage";
import TransferDetail from "./pages/TransferDetail";
import Transfers from "./pages/Transfers";
import Register from "./pages/Register";
import ResetPassword from "./pages/ResetPassword";
import VerifyEmail from "./pages/VerifyEmail";
import AdminCases from "./pages/admin/Cases";
import AdminEarnings from "./pages/admin/Earnings";
import FinanceOverview from "./pages/finance/FinanceOverview";
import FinanceInvoices from "./pages/finance/Invoices";
import InvoiceDetail from "./pages/finance/InvoiceDetail";
import FinanceReconcile from "./pages/finance/Reconcile";
import FinanceApprovals from "./pages/finance/Approvals";
import FinanceSettings from "./pages/finance/FinanceSettings";
import MyBills from "./pages/MyBills";
import Payouts from "./pages/finance/Payouts";
import Deposits from "./pages/finance/Deposits";
import OwnerMoney, { OwnerStatement } from "./pages/owner/OwnerMoney";
import AdminProperties from "./pages/admin/AdminProperties";
import AdminTransfers from "./pages/admin/AdminTransfers";
import Announcements from "./pages/admin/Announcements";
import AuditLog from "./pages/admin/AuditLog";
import People from "./pages/admin/People";
import PersonDetail from "./pages/admin/PersonDetail";
import Tickets from "./pages/Tickets";
import TicketPage from "./pages/TicketPage";
import ReviewDesk from "./pages/admin/ReviewDesk";
import Settings from "./pages/admin/Settings";
import Tenancies from "./pages/admin/Tenancies";
import MyProperties from "./pages/owner/MyProperties";
import ListWizard from "./pages/owner/ListWizard";

// Notification links say "/properties/:id". Owners and admins see different screens for the same property.
function PropertyRedirect() {
  const { id } = useParams();
  const { isStaff, loading } = useAuth();
  if (loading) return <Spinner />;
  return <Navigate to={isStaff ? `/admin/properties/${id}` : `/owner/properties/${id}`} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="homes" element={<Listings />} />
        <Route path="residences/:unitId" element={<ListingDetail />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="settings/notifications" element={<Navigate to="/account?tab=notifications" replace />} />

        <Route element={<RequireAuth />}>
          <Route path="account" element={<Account />} />
          <Route path="notifications" element={<Notifications />} />
          <Route element={<HomeLayout />}>
            <Route path="my-rentals" element={<MyRequests />} />
            <Route path="my-home" element={<MyHome />} />
            <Route path="my-tickets" element={<Tickets />} />
            <Route path="my-tickets/:key" element={<TicketPage />} />
            <Route path="saved" element={<Saved />} />
            <Route path="my-bills" element={<MyBills />} />
            <Route path="my-bills/:id" element={<InvoiceDetail tenantView />} />
          </Route>
          <Route path="cases/:id" element={<CaseDetail />} />
          <Route path="maintenance" element={<MaintenanceList />} />
          <Route path="maintenance/:id" element={<MaintenanceDetail />} />
          <Route path="leases/:id" element={<LeasePage />} />
          <Route path="transfers" element={<Transfers />} />
          <Route path="transfers/:id" element={<TransferDetail />} />
          <Route path="list" element={<ListWizard />} />
          <Route path="list/:id" element={<ListWizard />} />
          <Route path="my-tenancy" element={<Navigate to="/my-rentals" replace />} />
          <Route path="properties/:id" element={<PropertyRedirect />} />

          <Route path="owner" element={<OwnerLayout />}>
            <Route index element={<OwnerDashboard />} />
            <Route path="properties" element={<MyProperties />} />
            <Route path="tickets" element={<Tickets />} />
            <Route path="tickets/:key" element={<TicketPage />} />
            <Route path="requests" element={<OwnerRequests />} />
            <Route path="money" element={<OwnerMoney />} />
            <Route path="money/:id" element={<OwnerStatement />} />
            <Route path="tenants" element={<OwnerTenants />} />
            <Route path="properties/new" element={<Navigate to="/list" replace />} />
            <Route path="properties/:id" element={<PropertyManage />} />
          </Route>
        </Route>

        <Route element={<RequireAuth need="finance" />}>
          <Route path="finance" element={<FinanceLayout />}>
            <Route index element={<FinanceOverview />} />
            <Route element={<MoneyLayout />}>
              <Route path="invoices" element={<FinanceInvoices />} />
              <Route path="reconcile" element={<FinanceReconcile />} />
              <Route path="approvals" element={<FinanceApprovals />} />
              <Route path="payouts" element={<Payouts />} />
              <Route path="deposits" element={<Deposits />} />
            </Route>
            <Route path="tickets" element={<Tickets />} />
            <Route path="tickets/:key" element={<TicketPage />} />
            <Route path="invoices/:id" element={<InvoiceDetail />} />
            <Route path="cases" element={<AdminCases />} />
            <Route path="settings" element={<FinanceSettings />} />
          </Route>
        </Route>

        <Route element={<RequireAuth need="staff" />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<ReviewDesk />} />
            <Route path="tickets" element={<Tickets />} />
            <Route path="tickets/:key" element={<TicketPage />} />
            <Route path="properties" element={<AdminProperties />} />
            <Route path="properties/:id" element={<PropertyManage admin />} />
            <Route path="cases" element={<AdminCases />} />
            <Route path="rent-requests" element={<Navigate to="/admin/cases" replace />} />
            <Route path="more" element={<More />} />
            <Route path="tenancies" element={<Tenancies />} />
            <Route path="transfers" element={<AdminTransfers />} />
            <Route path="people" element={<People />} />
            <Route path="people/:id" element={<PersonDetail />} />
            <Route path="announcements" element={<Announcements />} />
            <Route path="audit" element={<AuditLog />} />
            <Route element={<RequireAuth need="super" />}>
              <Route path="earnings" element={<AdminEarnings />} />
              <Route path="settings" element={<Settings />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<div className="container page"><Empty title="Page not found">The page you are looking for does not exist.</Empty></div>} />
      </Route>
    </Routes>
  );
}
