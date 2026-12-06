import { Link, Outlet, useLocation } from "react-router-dom";
import "../styles/shell.css";

export interface SideItem { to: string; label: string; end?: boolean; count?: number; also?: string[] }
export interface SideGroup { label?: string; items: SideItem[] }

// Each person gets one short menu down the left side. The page they chose fills the rest.
export function SideMenu({ title, groups }: { title: string; groups: SideGroup[] }) {
  const { pathname, search } = useLocation();
  return (
      <nav className="side" aria-label={title}>
        <div className="side__title">{title}</div>
        {groups.map((group, index) => (
          <div className="side__group" key={group.label ?? index}>
            {group.label && <div className="side__label">{group.label}</div>}
            {group.items.map((item) => {
              // "also" keeps an item lit on the pages that belong under it. A "?" in "to" is a filtered view of the same page (Owners is People for owners).
              const [path, query] = item.to.split("?");
              const filtered = groups.some((g) => g.items.some((other) => other !== item && other.to.includes("?") && other.to.split("?")[0] === pathname && search.includes(other.to.split("?")[1])));
              const here = query ? pathname === path && search.includes(query) : (item.end ? pathname === path : pathname === path || pathname.startsWith(`${path}/`)) && !(filtered && pathname === path);
              const on = here || !!item.also?.some((prefix) => pathname.startsWith(prefix));
              return (
                <Link key={item.to} to={item.to} className={`side__link${on ? " active" : ""}`} aria-current={on ? "page" : undefined}>
                  <span>{item.label}</span>
                  {item.count ? <span className="side__count">{item.count}</span> : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
  );
}

export function SidebarShell({ title, groups }: { title: string; groups: SideGroup[] }) {
  return (
    <div className="shell">
      <SideMenu title={title} groups={groups} />
      <div className="shell__main"><Outlet /></div>
    </div>
  );
}
