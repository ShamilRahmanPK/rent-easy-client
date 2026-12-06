import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import { useCurrency } from "../lib/currency";
import { useAuth } from "../auth/AuthContext";
import { initials, timeAgo } from "../lib/format";
import type { NotificationItem, Page, User } from "../lib/types";
import { useToast } from "./Toast";

export const BRAND = "RentEasy";

// Sign-in style pages are a single focused card, so they have no footer.
const AUTH_PATHS = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];

// Server notifications carry short paths. This turns them into real screens for the signed-in person.
export function resolveLink(link: string | null, isStaff: boolean): string | null {
  if (!link) return null;
  const property = /^\/properties\/([^/]+)$/.exec(link);
  if (property) return isStaff ? `/admin/properties/${property[1]}` : `/owner/properties/${property[1]}`;
  if (link.startsWith("/admin/rent-requests")) return "/admin/rent-requests";
  if (link.startsWith("/settings/notifications")) return "/account?tab=notifications";
  return link;
}

function useOutsideClose<T extends HTMLElement>(onClose: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const handler = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) return event.key === "Escape" && onClose();
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", handler);
    };
  }, [onClose]);
  return ref;
}

function NotificationBell() {
  const { isStaff } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose<HTMLDivElement>(() => setOpen(false));

  // The bell count refreshes every 30 seconds.
  const count = useQuery({
    queryKey: ["notifications", "count"],
    queryFn: () => api.get<{ unreadCount: number }>("/notifications/unread-count"),
    refetchInterval: 30_000,
  });
  const list = useQuery({
    queryKey: ["notifications", "recent"],
    queryFn: () => api.get<Page<NotificationItem>>("/notifications", { pageSize: 8 }),
    enabled: open,
  });

  const refreshAll = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });
  const readAll = useMutation({ mutationFn: () => api.post("/notifications/read-all"), onSuccess: refreshAll });
  const readOne = useMutation({ mutationFn: (id: string) => api.patch(`/notifications/${id}/read`), onSuccess: refreshAll });

  const unread = count.data?.unreadCount ?? 0;

  return (
    <div className="menu-wrap" ref={ref}>
      <button type="button" className="iconbtn" aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" />
          <path d="M10 20a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && <span className="badge">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="menu">
          <div className="menu__head">
            <b>Notifications</b>
            <button type="button" className="link small" disabled={unread === 0} onClick={() => readAll.mutate()}>
              Mark all read
            </button>
          </div>
          <div className="menu__scroll">
            {list.isLoading && <p className="muted small" style={{ padding: 16 }}>Loading…</p>}
            {list.data?.items.length === 0 && <p className="muted" style={{ padding: 16 }}>You have no notifications yet.</p>}
            {list.data?.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`menu__item${item.read ? "" : " unread"}`}
                onClick={() => {
                  if (!item.read) readOne.mutate(item.id);
                  setOpen(false);
                  const target = resolveLink(item.link, isStaff);
                  if (target) navigate(target);
                }}
              >
                <b>{item.title}</b>
                <span className="muted small">{item.message}</span>
                <div className="muted small">{timeAgo(item.createdAt)}</div>
              </button>
            ))}
          </div>
          <Link to="/notifications" className="menu__item small" onClick={() => setOpen(false)} style={{ textAlign: "center" }}>
            See all notifications
          </Link>
        </div>
      )}
    </div>
  );
}

function AccountMenu({ user }: { user: User }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose<HTMLDivElement>(() => setOpen(false));

  return (
    <div className="menu-wrap" ref={ref}>
      <button type="button" className="avatar" aria-label="Account menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials(user.fullName)}
      </button>
      {open && (
        <div className="menu menu--narrow">
          <div className="menu__head" style={{ display: "block" }}>
            <b>{user.fullName}</b>
            <div className="muted small">ID {user.userId}</div>
          </div>
          <Link to="/account" className="menu__item" onClick={() => setOpen(false)}>My profile</Link>
          <Link to="/my-rentals" className="menu__item" onClick={() => setOpen(false)}>My rentals</Link>
          <Link to="/saved" className="menu__item" onClick={() => setOpen(false)}>Saved homes</Link>
          <Link to="/maintenance" className="menu__item" onClick={() => setOpen(false)}>Maintenance</Link>
          <Link to="/transfers" className="menu__item" onClick={() => setOpen(false)}>Ownership transfers</Link>
          <Link to="/notifications" className="menu__item" onClick={() => setOpen(false)}>Notifications</Link>
          <button
            type="button"
            className="menu__item"
            onClick={async () => {
              setOpen(false);
              await logout();
              navigate("/");
            }}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function VerifyBanner({ user }: { user: User }) {
  const toast = useToast();
  const resend = useMutation({
    mutationFn: () => api.post("/auth/resend-verification"),
    onSuccess: () => toast.success("Verification email sent. Check your inbox."),
    onError: toast.error,
  });
  if (user.emailVerified) return null;
  return (
    <div className="banner" role="status">
      <div className="container row row--between">
        <span>Please verify your email address to list a property or request a home.</span>
        <button type="button" className="link" disabled={resend.isPending} onClick={() => resend.mutate()}>
          {resend.isPending ? "Sending…" : "Resend verification email"}
        </button>
      </div>
    </div>
  );
}

// Gives every table cell its column name, so the phone layout (CSS) can show "Due · 1 Dec" instead of a bare value.
function useResponsiveTables() {
  useEffect(() => {
    const label = () => {
      document.querySelectorAll<HTMLTableElement>("table.table").forEach((table) => {
        const heads = Array.from(table.querySelectorAll("thead th")).map((th) => th.textContent?.trim() ?? "");
        if (heads.length === 0) return;
        table.querySelectorAll("tbody tr").forEach((row) => Array.from(row.children).forEach((cell, index) => { if (heads[index] && cell.getAttribute("data-label") !== heads[index]) cell.setAttribute("data-label", heads[index]); }));
      });
    };
    label();
    const observer = new MutationObserver(label);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
}

export function Layout() {
  useResponsiveTables();
  const { user, isStaff, isFinance, has } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <>
      <a href="#main" className="sr-only">Skip to content</a>
      <header className="mast">
        <div className="container mast__bar">
          <button type="button" className="iconbtn mast__menu" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((value) => !value)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
          <Link to="/" className="mast__brand">{BRAND}</Link>
          <nav className={`mast__nav${menuOpen ? " open" : ""}`} aria-label="Main">
            <NavLink to="/homes">Homes</NavLink>
            <NavLink to={user ? "/owner/properties" : "/list"}>For owners</NavLink>
            {user && <NavLink to={has("tenant") ? "/my-home" : "/my-rentals"} className={({ isActive }) => (isActive || ["/my-rentals", "/my-home", "/my-bills", "/saved"].some((path) => location.pathname.startsWith(path)) ? "active" : undefined)}>My home</NavLink>}
            {isStaff && <NavLink to="/admin">Admin</NavLink>}
            {isFinance && <NavLink to="/finance">Finance</NavLink>}
            <NavLink to="/list" className="mast__mobile-only">List your property</NavLink>
            {!user && <NavLink to="/register" className="mast__mobile-only">Create account</NavLink>}
          </nav>
          <div className="mast__tools">
            <Link to="/list" className="btn btn--sm hide-sm">List your property</Link>
            {user ? (
              <>
                <NotificationBell />
                <AccountMenu user={user} />
              </>
            ) : (
              <Link to="/login" className="link small">Sign in</Link>
            )}
          </div>
        </div>
      </header>
      {user && <VerifyBanner user={user} />}
      <main id="main">
        <Outlet />
      </main>
      {!AUTH_PATHS.some((path) => location.pathname.startsWith(path)) && <SiteFooter />}
    </>
  );
}

function SiteFooter() {
  const { user } = useAuth();
  const currency = useCurrency();
  const filters = useQuery({ queryKey: ["public", "filters"], queryFn: () => api.get<{ cityCounts: { city: string; count: number }[] }>("/public/filters"), staleTime: 5 * 60_000 });
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__grid">
          <div>
            <div className="footer__brand">{BRAND}</div>
            <p>Homes to rent across the Philippines, checked by our team before they are listed. Prices are in {currency}.</p>
          </div>
          <div>
            <h4>Browse homes</h4>
            <ul>
              <li><Link to="/homes">All homes</Link></li>
              {filters.data?.cityCounts.slice(0, 4).map((row) => <li key={row.city}><Link to={`/homes?city=${encodeURIComponent(row.city)}`}>Homes in {row.city}</Link></li>)}
            </ul>
          </div>
          <div>
            <h4>For owners</h4>
            <ul>
              <li><Link to="/list">List your property</Link></li>
              <li><Link to={user ? "/owner/properties" : "/login"}>My properties</Link></li>
            </ul>
          </div>
          <div>
            <h4>Account</h4>
            <ul>
              {user ? (
                <>
                  <li><Link to="/account">My profile</Link></li>
                  <li><Link to="/my-rentals">My home</Link></li>
                  <li><Link to="/transfers">Ownership transfers</Link></li>
                  <li><Link to="/notifications">Notifications</Link></li>
                </>
              ) : (
                <>
                  <li><Link to="/login">Sign in</Link></li>
                  <li><Link to="/register">Create account</Link></li>
                </>
              )}
            </ul>
          </div>
        </div>
        <div className="footer__bottom">© {new Date().getFullYear()} {BRAND}. All prices are in {currency}.</div>
      </div>
    </footer>
  );
}

export function SubNav({ items }: { items: { to: string; label: string; end?: boolean; count?: number; also?: string[] }[] }) {
  const { pathname } = useLocation();
  return (
    <div className="subnav">
      <div className="container" role="navigation" aria-label="Section">
        {items.map((item) => (
          // "also" keeps a menu item lit while the person is on one of the pages that belong under it.
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => (isActive || item.also?.some((prefix) => pathname.startsWith(prefix)) ? "active" : undefined)}>
            {item.label}
            {item.count ? <span className="count">{item.count}</span> : null}
          </NavLink>
        ))}
      </div>
    </div>
  );
}

export function AdminLayout() {
  const queue = useQuery({
    queryKey: ["admin", "counts"],
    queryFn: async () => {
      const [pending, requests, transfers, maintenance] = await Promise.all([
        api.get<Page<unknown>>("/properties", { queue: "pending", pageSize: 1 }),
        api.get<{ waitingOnTeam: number }>("/cases/summary"),
        api.get<Page<unknown>>("/transfers", { queue: "review", pageSize: 1 }),
        api.get<{ toHandle: number }>("/maintenance/summary"),
      ]);
      return { pending: pending.total, requests: requests.waitingOnTeam, transfers: transfers.total, maintenance: maintenance.toHandle };
    },
    refetchInterval: 60_000,
  });
  const q = queue.data;

  // Five doors. Today shows everything waiting; the rest of the areas are one click away under "More".
  return (
    <>
      <SubNav
        items={[
          { to: "/admin", label: "Today", end: true, count: q ? q.pending + q.transfers + q.maintenance : undefined },
          { to: "/admin/cases", label: "Deals", count: q?.requests, also: ["/admin/rent-requests"] },
          { to: "/admin/properties", label: "Properties", count: q?.pending },
          { to: "/admin/people", label: "People" },
          { to: "/admin/more", label: "More", also: ["/admin/tenancies", "/admin/transfers", "/admin/announcements", "/admin/audit", "/admin/earnings", "/admin/settings"] },
        ]}
      />
      <Outlet />
    </>
  );
}

// The accountant's area: the books for rent, bills, refunds and matching to statements.
export function FinanceLayout() {
  const summary = useQuery({ queryKey: ["finance", "summary"], queryFn: () => api.get<{ toApprove: number; toReconcile: number; disputed: number; overdue: number; payoutsToPay: number; depositsToReturn: number }>("/finance/summary"), refetchInterval: 60_000 });
  const d = summary.data;
  return (
    <>
      <SubNav
        items={[
          { to: "/finance", label: "Today", end: true, count: d ? d.toApprove + d.toReconcile + d.overdue : undefined },
          { to: "/finance/invoices", label: "Money", also: ["/finance/reconcile", "/finance/approvals", "/finance/payouts", "/finance/deposits"] },
          { to: "/finance/cases", label: "Deals" },
          { to: "/finance/settings", label: "Settings" },
        ]}
      />
      <Outlet />
    </>
  );
}

// Bills, reconcile and approvals are three views of the same job, so they share one place with tabs.
export function MoneyLayout() {
  const summary = useQuery({ queryKey: ["finance", "summary"], queryFn: () => api.get<{ toApprove: number; toReconcile: number; disputed: number; overdue: number; payoutsToPay: number; depositsToReturn: number }>("/finance/summary"), refetchInterval: 60_000 });
  const d = summary.data;
  const tab = ({ isActive }: { isActive: boolean }) => (isActive ? "active" : undefined);
  return (
    <>
      <div className="container tabstrip" role="navigation" aria-label="Money">
        <NavLink to="/finance/invoices" className={tab}>Bills{d?.overdue ? <span className="count">{d.overdue}</span> : null}</NavLink>
        <NavLink to="/finance/reconcile" className={tab}>Match to statement{d?.toReconcile ? <span className="count">{d.toReconcile}</span> : null}</NavLink>
        <NavLink to="/finance/payouts" className={tab}>Owner payouts{d?.payoutsToPay ? <span className="count">{d.payoutsToPay}</span> : null}</NavLink>
        <NavLink to="/finance/deposits" className={tab}>Deposits{d?.depositsToReturn ? <span className="count">{d.depositsToReturn}</span> : null}</NavLink>
        <NavLink to="/finance/approvals" className={tab}>Refunds to approve{d?.toApprove ? <span className="count">{d.toApprove}</span> : null}</NavLink>
      </div>
      <Outlet />
    </>
  );
}

export function OwnerLayout() {
  // What needs the owner shows on the dashboard. The menu has three doors.
  const summary = useQuery({ queryKey: ["owner", "summary"], queryFn: () => api.get<{ pendingRequests: number; openMaintenance: number }>("/owner/summary"), refetchInterval: 60_000 });
  const d = summary.data;
  return (
    <>
      <SubNav
        items={[
          { to: "/owner", label: "Dashboard", end: true, count: d ? d.pendingRequests + d.openMaintenance : undefined, also: ["/owner/requests"] },
          { to: "/owner/properties", label: "Properties" },
          { to: "/owner/money", label: "Money" },
          { to: "/owner/tenants", label: "Tenants and leases" },
        ]}
      />
      <Outlet />
    </>
  );
}

// A renter or tenant's own area: requests, the home they live in, and saved homes.
export function HomeLayout() {
  const { user } = useAuth();
  const cases = useQuery({ queryKey: ["cases", "mine"], queryFn: () => api.get<Page<{ id: string; status: string; waitingOn: string | null; property: { name: string }; unit: { unitNumber: string } }>>("/cases", { role: "renter", view: "all", pageSize: 50 }), enabled: !!user });
  const bills = useQuery({ queryKey: ["bills", "mine"], queryFn: () => api.get<{ due: number; overdue: number; items: { id: string; code: string; balance: number; overdue: boolean; status: string }[] }>("/bills"), enabled: !!user });

  // The one thing that matters most right now, shown above every page in this area.
  const waiting = cases.data?.items.find((item) => item.status === "Pending" && item.waitingOn === "renter");
  const late = bills.data?.items.find((item) => item.overdue);
  const next = late
    ? { title: "A bill is overdue", text: `${late.code}: PHP ${late.balance.toLocaleString("en-PH")} is waiting to be paid.`, to: `/my-bills/${late.id}`, label: "See the bill" }
    : waiting
      ? { title: "RentEasy is waiting for your answer", text: `About ${waiting.property.name}, ${waiting.unit.unitNumber}. A short reply keeps your request moving.`, to: `/cases/${waiting.id}`, label: "Reply" }
      : null;

  return (
    <>
      <SubNav
        items={[
          { to: "/my-rentals", label: "My requests", count: cases.data?.items.filter((item) => item.status === "Pending" && item.waitingOn === "renter").length },
          { to: "/my-home", label: "My home", count: bills.data?.overdue, also: ["/my-bills"] },
          { to: "/saved", label: "Saved" },
        ]}
      />
      {next && (
        <div className="container">
          <div className="nextcard">
            <div><b>{next.title}</b><p>{next.text}</p></div>
            <Link className="btn" to={next.to}>{next.label}</Link>
          </div>
        </div>
      )}
      <Outlet />
    </>
  );
}
