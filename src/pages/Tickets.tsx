import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Empty, PageHeader, Spinner } from "../components/ui";
import { timeAgo } from "../lib/format";
import { usePageTitle } from "../lib/hooks";
import { WAITING_TEXT, type Ticket } from "../lib/ticketTypes";
import CaseDetail from "./cases/CaseDetail";
import InvoiceDetail from "./finance/InvoiceDetail";
import MaintenanceDetail from "./maintenance/MaintenanceDetail";
import "../styles/shell.css";

// Moving out and the deposit are about a tenancy. The facts come with the ticket; the actions are on the pages that already do them.
function TenancyFacts({ ticket }: { ticket: Ticket }) {
  const { isFinance, isStaff } = useAuth();
  const go = ticket.as === "renter" ? { to: "/my-home", label: "Open my home" } : ticket.kind === "deposit" && isFinance ? { to: "/finance/deposits", label: "Open deposits" } : isStaff ? { to: "/admin/tenancies", label: "Open tenants" } : null;
  return (
    <>
      <div style={{ padding: "8px 24px 0" }}>
        <h2 style={{ margin: 0 }}>{ticket.title}</h2>
      </div>
      <dl className="ticketfacts">
        {(ticket.facts ?? []).map((fact) => <div key={fact.k}><dt>{fact.k}</dt><dd>{fact.v}</dd></div>)}
      </dl>
      {go && <div style={{ padding: "0 24px 24px" }}><Link className="btn" to={go.to}>{go.label}</Link></div>}
    </>
  );
}

function Pane({ ticket }: { ticket: Ticket }) {
  switch (ticket.ref.type) {
    // The existing pages run inside the pane. They are the same pages, so nothing about them changes.
    case "case": return <div className="ticketpane"><CaseDetail openId={ticket.ref.id} /></div>;
    case "maintenance": return <div className="ticketpane"><MaintenanceDetail openId={ticket.ref.id} /></div>;
    case "invoice": return <div className="ticketpane"><InvoiceDetail openId={ticket.ref.id} tenantView={ticket.as === "renter"} /></div>;
    default: return <TenancyFacts ticket={ticket} />;
  }
}

// The one place to work. The list of tickets on the left, the open ticket on the right.
export default function Tickets() {
  usePageTitle("Tickets");
  const [params, setParams] = useSearchParams();
  const query = useQuery({ queryKey: ["tickets"], queryFn: () => api.get<{ items: Ticket[]; mine: number }>("/tickets"), refetchInterval: 30_000 });
  const [filter, setFilter] = useState<"me" | "all" | null>(null);
  const items = query.data?.items ?? [];
  const mine = items.filter((item) => item.mine);
  // Start on "Waiting for me" when something is, otherwise show everything.
  const mode = filter ?? (mine.length > 0 ? "me" : "all");
  const shown = mode === "me" ? mine : items;
  const wanted = params.get("t");
  const open = items.find((item) => item.key === wanted) ?? null;
  const selected = open ?? shown[0] ?? null;

  useEffect(() => { window.scrollTo(0, 0); }, [wanted]);

  if (query.isLoading) return <Spinner />;
  return (
    <div className="container container--wide page">
      <PageHeader eyebrow="Work" title="Tickets" subtitle="Every job that needs a person, in one list. Open one to work on it here." />
      {items.length === 0 ? (
        <Empty title="Nothing needs anyone right now">New requests, repairs, payments and move-outs will appear here.</Empty>
      ) : (
        <div className={`tickets${open ? " has-open" : ""}`}>
          <section className="tickets__list" aria-label="Ticket list">
            <div className="tickets__filters">
              <button type="button" className={`tickets__pill${mode === "me" ? " on" : ""}`} onClick={() => setFilter("me")}>Waiting for me{mine.length ? ` (${mine.length})` : ""}</button>
              <button type="button" className={`tickets__pill${mode === "all" ? " on" : ""}`} onClick={() => setFilter("all")}>All tickets ({items.length})</button>
            </div>
            {shown.length === 0 && <p className="muted" style={{ padding: 18 }}>Nothing is waiting for you.</p>}
            {shown.map((item) => (
              <button key={item.key} type="button" className={`tickets__row${selected?.key === item.key ? " on" : ""}`} onClick={() => setParams({ t: item.key })}>
                <span className="tickets__top"><span className="tickets__type">{item.type}</span><span>{timeAgo(item.at)}</span></span>
                <span className="tickets__title">{item.title}</span>
                <span className="tickets__meta">{item.place} · {item.who}</span>
                {item.waiting && <span className={`tickets__wait${item.mine ? " mine" : ""}`}>{item.mine ? "Waiting for you" : `Waiting for ${WAITING_TEXT[item.waiting]}`}</span>}
              </button>
            ))}
          </section>
          <section className="tickets__pane" aria-label="Ticket">
            {selected ? (
              <>
                {open && <div style={{ padding: "12px 24px 0" }} className="tickets__back"><button type="button" className="link small" onClick={() => setParams({})}>← All tickets</button></div>}
                {/* Rent requests and repairs already show their own progress bar inside the page. The others get this one. */}
                {selected.kind !== "rent" && selected.kind !== "repair" && (
                  <div className="tickets__head">
                    <ol className="tickets__steps" aria-label="Progress">
                      {selected.steps.map((label, index) => <li key={label} className={index < selected.stage ? "done" : index === selected.stage ? "now" : undefined}>{label}</li>)}
                    </ol>
                  </div>
                )}
                <Pane key={selected.key} ticket={selected} />
              </>
            ) : (
              <div className="tickets__empty">Choose a ticket on the left.</div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
