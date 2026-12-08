import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { MessageDrawerContext } from "../components/MessagePanel";
import { Empty, Spinner } from "../components/ui";
import { formatDate, timeAgo } from "../lib/format";
import { usePageTitle } from "../lib/hooks";
import { WAITING_TEXT, guideFor, type Ticket } from "../lib/ticketTypes";
import CaseDetail from "./cases/CaseDetail";
import InvoiceDetail from "./finance/InvoiceDetail";
import MaintenanceDetail from "./maintenance/MaintenanceDetail";
import "../styles/shell.css";

// Moving out and the deposit are about a tenancy. The facts come with the ticket; the actions are on the pages that already do them.
function TenancyFacts({ ticket }: { ticket: Ticket }) {
  const { isFinance, isStaff } = useAuth();
  const go = ticket.as === "renter" ? { to: "/my-home", label: "Open my home" } : ticket.kind === "deposit" && isFinance ? { to: "/finance/deposits", label: "Open deposits" } : isStaff ? { to: "/admin/tenancies", label: "Open tenants" } : null;
  return (
    <section className="ticketwork">
      <h2>Details</h2>
      <dl className="ticketfacts">
        {(ticket.facts ?? []).map((fact) => <div key={fact.k}><dt>{fact.k}</dt><dd>{fact.v}</dd></div>)}
      </dl>
      {go && <Link className="btn" to={go.to}>{go.label}</Link>}
    </section>
  );
}

// The existing pages do the work and run inside this one. They are the same pages, so what they do does not change.
function Work({ ticket }: { ticket: Ticket }) {
  switch (ticket.ref.type) {
    case "case": return <CaseDetail openId={ticket.ref.id} />;
    case "maintenance": return <MaintenanceDetail openId={ticket.ref.id} />;
    case "invoice": return <InvoiceDetail openId={ticket.ref.id} tenantView={ticket.as === "renter"} />;
    default: return <TenancyFacts ticket={ticket} />;
  }
}


// One ticket on its own page. A summary on the left, the work on the right.
export default function TicketPage() {
  const { key = "" } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const base = pathname.slice(0, pathname.lastIndexOf("/"));
  const [copied, setCopied] = useState(false);
  const query = useQuery({ queryKey: ["ticket", key], queryFn: () => api.get<Ticket>(`/tickets/${encodeURIComponent(key)}`), retry: false, refetchInterval: 30_000 });
  // The messages of this ticket live in a drawer beside the work, opened on request.
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const report = useCallback((id: string, count: number | null) => {
    setCounts((now) => {
      if (count === null) { if (!(id in now)) return now; const { [id]: _gone, ...rest } = now; return rest; }
      return now[id] === count ? now : { ...now, [id]: count };
    });
  }, []);
  const drawer = useMemo(() => ({ target, open, setOpen, report }), [target, open, report]);
  const hasMessages = Object.keys(counts).length > 0;
  const messageCount = Object.values(counts).reduce((sum, n) => sum + n, 0);
  useEffect(() => { setOpen(false); }, [key]);
  // While the panel is open and the tab is in view, look for new messages every 5 seconds. Otherwise the pages' own 30 second refresh is enough.
  const refType = query.data?.ref.type;
  const refId = query.data?.ref.id;
  useEffect(() => {
    if (!open || !refType || !refId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (refType === "case") queryClient.invalidateQueries({ queryKey: ["case", refId] });
      else if (refType === "maintenance") queryClient.invalidateQueries({ queryKey: ["maintenance", "detail", refId] });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [open, refType, refId, queryClient]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const ticket = query.data;
  usePageTitle(ticket ? ticket.title : "Ticket");

  // Any step taken on this page (accept, mark fixed, record a payment...) changes the ticket, so the ticket and the lists are read again straight away.
  const acted = useRef(false);
  useEffect(() => {
    return queryClient.getMutationCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success") return;
      acted.current = true;
      queryClient.invalidateQueries({ queryKey: ["ticket"] });
      queryClient.invalidateQueries({ queryKey: ["tickets"] });
    });
  }, [queryClient]);

  // Say what changed when the step moves, whether this person did it or somebody else did.
  const [notice, setNotice] = useState<{ text: string; tone: "ok" | "info" } | null>(null);
  const seen = useRef<{ key: string; stage: number; waiting: string | null; mine: boolean } | null>(null);
  const last = useRef<Ticket | null>(null);
  useEffect(() => {
    if (!ticket) return;
    last.current = ticket;
    const before = seen.current;
    seen.current = { key: ticket.key, stage: ticket.stage, waiting: ticket.waiting, mine: ticket.mine };
    if (!before || before.key !== ticket.key) { setNotice(null); return; }
    if (before.stage === ticket.stage && before.waiting === ticket.waiting && before.mine === ticket.mine) return;
    const step = ticket.steps[Math.min(ticket.stage, ticket.steps.length - 1)];
    const now = !ticket.waiting ? "Nothing is waiting any more." : ticket.mine ? "It is your turn." : `Now waiting for ${WAITING_TEXT[ticket.waiting]}.`;
    const mine = acted.current;
    acted.current = false;
    setNotice({ text: `${mine ? "" : "Someone else updated this ticket. "}Step: ${step}. ${now}`, tone: mine ? "ok" : "info" });
  }, [ticket]);
  useEffect(() => { setNotice(null); seen.current = null; last.current = null; }, [key]);

  // The next ticket waiting for this person, for when this one is no longer theirs.
  const needsNext = Boolean(ticket && !ticket.mine) || (query.isError && last.current !== null);
  const nextQuery = useQuery({ queryKey: ["tickets", "next", key], queryFn: () => api.get<{ items: Ticket[]; mine: number }>("/tickets", { filter: "me", pageSize: 5 }), enabled: needsNext });
  const nextTicket = nextQuery.data?.items.find((item) => item.key !== key) ?? null;
  const nextLink = nextTicket ? `${base}/${encodeURIComponent(nextTicket.key)}` : null;

  if (query.isLoading) return <Spinner />;
  // The ticket was open a moment ago and is gone now: the job is finished.
  if (query.isError && query.error instanceof ApiError && query.error.status === 404 && last.current) {
    const done = last.current;
    return (
      <div className="container container--wide page">
        <div className="ticketdone">
          <span className="ticketdone__mark" aria-hidden="true">✓</span>
          <h1>That ticket is finished</h1>
          <p className="muted">{done.title} · {done.place}. Nothing more is needed here.</p>
          <div className="row" style={{ justifyContent: "center", gap: 10 }}>
            {nextLink && <Link className="btn" to={nextLink}>Next ticket waiting for you</Link>}
            <Link className={nextLink ? "btn btn--ghost" : "btn"} to={base}>Back to all tickets</Link>
          </div>
        </div>
      </div>
    );
  }
  if (query.isError || !ticket) {
    return (
      <div className="container container--wide page">
        <Empty title="This ticket is not here any more">
          <p>It may be finished, or it belongs to someone else.</p>
          <button type="button" className="btn" onClick={() => navigate(base)}>Back to all tickets</button>
        </Empty>
      </div>
    );
  }
  const finished = ticket.stage >= ticket.steps.length - 1 && !ticket.waiting;
  const guide = guideFor(ticket);
  const copy = async () => { await navigator.clipboard?.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 1800); };
  return (
    <MessageDrawerContext.Provider value={drawer}>
    <div className={`container container--wide page ticketpage${open ? " has-drawer" : ""}`}>
      <nav className="ticketpage__crumbs" aria-label="Breadcrumb"><Link className="link" to={base}>← All tickets</Link></nav>
      <header className="ticketpage__head">
        <div>
          <span className="tickets__type">{ticket.type}</span>
          <h1>{ticket.title}</h1>
          <p className="muted">{ticket.place} · {ticket.who}</p>
        </div>
        <div className="ticketpage__actions">
          {ticket.waiting && <span className={`tickets__wait${ticket.mine ? " mine" : ""}`}>{ticket.mine ? "Waiting for you" : `Waiting for ${WAITING_TEXT[ticket.waiting]}`}</span>}
          {hasMessages && <button type="button" className={`btn btn--sm${open ? " btn--ghost" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Close messages" : `Messages${messageCount ? ` (${messageCount})` : ""}`}</button>}
          <button type="button" className="btn btn--ghost btn--sm" onClick={copy}>{copied ? "Link copied" : "Copy link"}</button>
        </div>
      </header>
      {notice && (
        <div className={`ticketnote ticketnote--${notice.tone}`} role="status">
          <span>{notice.text}</span>
          <span className="row" style={{ gap: 8 }}>
            {!ticket.mine && nextLink && <Link className="btn btn--sm" to={nextLink}>Next ticket</Link>}
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setNotice(null)}>Dismiss</button>
          </span>
        </div>
      )}
      <div className="ticketpage__grid">
        <aside className="ticketpage__side">
          {/* Rent requests and repairs already show their own, finer progress bar in the work area. */}
          {ticket.kind !== "rent" && ticket.kind !== "repair" && <section className="ticketcard">
            <h2>Progress</h2>
            <ol className="ticketsteps">
              {ticket.steps.map((label, index) => (
                <li key={label} className={index < ticket.stage || finished ? "done" : index === ticket.stage ? "now" : undefined}>
                  <span className="ticketsteps__dot">{index < ticket.stage || finished ? "✓" : index + 1}</span>{label}
                </li>
              ))}
            </ol>
          </section>}
          <section className="ticketcard">
            <h2>At a glance</h2>
            <dl className="ticketfacts ticketfacts--stack">
              <div><dt>Type</dt><dd>{ticket.type}</dd></div>
              <div><dt>Home</dt><dd>{ticket.place}</dd></div>
              <div><dt>Person</dt><dd>{ticket.who}</dd></div>
              <div><dt>Waiting for</dt><dd>{ticket.waiting ? (ticket.mine ? "You" : WAITING_TEXT[ticket.waiting]) : "Nobody. It is done."}</dd></div>
              <div><dt>Last change</dt><dd>{timeAgo(ticket.at)} · {formatDate(ticket.at)}</dd></div>
            </dl>
          </section>
          <section className={`ticketcard ticketguide ticketguide--${guide.tone}`}>
            <h2>{guide.tone === "your" ? "Your turn" : guide.tone === "done" ? "All done" : "Next"}</h2>
            <h3>{guide.title}</h3>
            <p>{guide.text}</p>
            {guide.tone !== "your" && nextLink && <Link className="btn btn--sm" to={nextLink}>Next ticket waiting for you</Link>}
          </section>
        </aside>
        <main className="ticketpage__work"><Work key={ticket.key} ticket={ticket} /></main>
      </div>
      {/* Always in the page, so a conversation keeps what was typed while the drawer is closed. */}
      <aside className={`msgdrawer${open ? " is-open" : ""}`} aria-label="Messages" aria-hidden={!open}>
        <header className="msgdrawer__head">
          <h2>Messages</h2>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setOpen(false)}>Close</button>
        </header>
        <div className="msgdrawer__body" ref={setTarget} />
      </aside>
      {open && <button type="button" className="msgdrawer__scrim" aria-label="Close messages" onClick={() => setOpen(false)} />}
    </div>
    </MessageDrawerContext.Provider>
  );
}
