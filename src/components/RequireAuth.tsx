import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Empty, Spinner } from "./ui";

interface Props {
  // "staff" means admin or super admin. "super" means super admin only.
  need?: "staff" | "super" | "owner" | "finance";
}

export function RequireAuth({ need }: Props) {
  const { user, loading, isStaff, isSuperAdmin, isFinance, has } = useAuth();
  const location = useLocation();

  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;

  const allowed = need === "staff" ? isStaff : need === "super" ? isSuperAdmin : need === "finance" ? isFinance : true;
  // Owner pages are open to anyone signed in: a user becomes an owner by submitting a property.
  if (need === "owner" && !(has("owner") || has("user"))) return <Navigate to="/" replace />;

  if (!allowed) {
    return (
      <div className="container page">
        <Empty title={need === "finance" ? "This area is for the accountant" : "This area is for the RentEasy team"}>
          <p>Your account does not have access to this page. If you are looking for homes or your own rentals, start from the homepage.</p>
          <p style={{ marginTop: 14 }}><Link className="btn" to="/">Go to the homepage</Link></p>
        </Empty>
      </div>
    );
  }
  return <Outlet />;
}
