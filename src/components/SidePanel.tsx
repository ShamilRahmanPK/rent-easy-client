import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { Page } from "../lib/types";
import "../styles/asides.css";

// A list on the left and a helper panel on the right. Under 1100px the panel sits below the list.
export function WithAside({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  return (
    <div className="withaside">
      <div className="withaside__main">{children}</div>
      <aside className="withaside__aside">{aside}</aside>
    </div>
  );
}

export function AsideCard({ title, eyebrow, brand, children }: { title?: string; eyebrow?: string; brand?: boolean; children: ReactNode }) {
  return (
    <section className={`aside${brand ? " aside--brand" : ""}`}>
      {eyebrow && <div className="aside__eyebrow">{eyebrow}</div>}
      {title && <h2 className="aside__title">{title}</h2>}
      {children}
    </section>
  );
}

export const AsideText = ({ children }: { children: ReactNode }) => <p className="aside__text">{children}</p>;

export function AsideSteps({ steps }: { steps: { title: string; text: string }[] }) {
  return (
    <ol className="aside__steps">
      {steps.map((step) => <li key={step.title}><b>{step.title}</b><span>{step.text}</span></li>)}
    </ol>
  );
}

export interface AsideRow {
  label: ReactNode;
  value?: ReactNode;
  tone?: "warn" | "bad" | "ok";
  active?: boolean;
  onClick?: () => void;
}

// Rows with a number on the right. A row with onClick is a button, so it can set the list's own filter.
export function AsideRows({ rows }: { rows: AsideRow[] }) {
  return (
    <div className="aside__rows">
      {rows.map((row, index) => {
        const inner = (
          <>
            <span>{row.label}</span>
            {row.value !== undefined && <span className={`aside__num${row.tone ? ` aside__num--${row.tone}` : ""}`}>{row.value}</span>}
          </>
        );
        const className = `aside__row${row.active ? " aside__row--on" : ""}`;
        return row.onClick ? (
          <button key={index} type="button" className={className} aria-pressed={row.active} onClick={row.onClick}>{inner}</button>
        ) : (
          <div key={index} className={className}>{inner}</div>
        );
      })}
    </div>
  );
}

export function AsideBar({ parts }: { parts: { label: string; value: number; tone: "ok" | "brass" | "line" }[] }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const dot: Record<string, string> = { ok: "var(--ok)", brass: "var(--brass)", line: "#cfcbbf" };
  return (
    <div>
      <div className="aside__bar" role="img" aria-label={parts.map((part) => `${part.value} ${part.label}`).join(", ")}>
        {total > 0 && parts.filter((part) => part.value > 0).map((part) => <span key={part.label} className={`tone-${part.tone}`} style={{ width: `${(part.value / total) * 100}%` }} />)}
      </div>
      <div className="aside__legend">
        {parts.map((part) => <span key={part.label}><i style={{ background: dot[part.tone] }} />{part.value} {part.label}</span>)}
      </div>
    </div>
  );
}

const Dot = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="4" /></svg>;
const Tick = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" strokeLinecap="round" strokeLinejoin="round" /></svg>;

// A to-do list ("Next steps") or a checklist ("What to check").
export function AsideTodo({ items, check }: { items: { text: ReactNode; hint?: ReactNode }[]; check?: boolean }) {
  return (
    <ul className={`aside__todo${check ? " aside__todo--check" : ""}`}>
      {items.map((item, index) => <li key={index}>{check ? <Tick /> : <Dot />}<span>{item.text}{item.hint && <small>{item.hint}</small>}</span></li>)}
    </ul>
  );
}

export function AsideLinks({ links }: { links: { to: string; label: string }[] }) {
  return <div className="aside__links">{links.map((link) => <Link key={link.to} className="link small" to={link.to}>{link.label}</Link>)}</div>;
}

// The total of a filtered list, using the list endpoint with a page of one, so a panel can show a number cheaply.
// `root` is the first part of the key the page already invalidates ("properties", "people", "tenancies", "rent-requests"), so the numbers refresh with the list.
export function useCount(root: string, path: string, params: Record<string, string | number | undefined>) {
  const query = useQuery({
    queryKey: [root, "count", path, params],
    queryFn: () => api.get<Page<unknown>>(path, { ...params, pageSize: 1 }),
    staleTime: 20_000,
  });
  return query.data?.total;
}
