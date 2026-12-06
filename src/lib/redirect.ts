import type { Role } from "./types";

const AUTH_PAGES = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];

// Where to send a person after signing in or creating an account: back to the page they were trying to open,
// but only if they are allowed to open it. Someone who tried /admin while signed out and then registered
// as a normal user must not be dropped on a page that refuses them.
export function safeReturnPath(from: string | null | undefined, roles: Role[] | undefined): string | null {
  if (!from || !from.startsWith("/") || from.startsWith("//")) return null;
  const path = from.split("?")[0].split("#")[0];
  if (AUTH_PAGES.some((page) => path === page || path.startsWith(`${page}/`))) return null;

  const isStaff = !!roles?.some((role) => role === "admin" || role === "super_admin");
  const isSuperAdmin = !!roles?.includes("super_admin");
  if ((path === "/admin/settings" || path.startsWith("/admin/settings/")) && !isSuperAdmin) return null;
  const isFinance = !!roles?.some((role) => role === "accountant" || role === "super_admin");
  if ((path === "/finance" || path.startsWith("/finance/")) && !isFinance) return null;
  if ((path === "/admin" || path.startsWith("/admin/")) && !isStaff) return null;
  return from;
}
