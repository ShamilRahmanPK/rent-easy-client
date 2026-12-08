import { Link, useLocation, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import { Empty, PageHeader, Pagination, Spinner } from "../components/ui";
import { timeAgo } from "../lib/format";
import { useDebounced, usePageTitle } from "../lib/hooks";
import { WAITING_TEXT, type Ticket } from "../lib/ticketTypes";
import "../styles/shell.css";

const KINDS: Array<[string, string]> = [["", "All types"], ["rent", "Rent requests"], ["repair", "Repairs"], ["payment", "Payments"], ["moveout", "Move-outs"], ["deposit", "Deposits"]];
const WAITING: Array<[string, string]> = [["", "Anyone"], ["team", "RentEasy team"], ["owner", "The owner"], ["renter", "The renter"], ["accountant", "The accountant"]];

interface TicketPage { items: Ticket[]; total: number; page: number; pages: number; mine: number; all: number; kinds: Record<string, number> }

// Every job that needs a person, as a table. Open one to get its own page.
export default function Tickets() {
  usePageTitle("Tickets");
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  // Everything the admin chose is in the address, so Back from a ticket returns to the same list.
  const tab = params.get("tab") as "me" | "all" | null;
  const kind = params.get("kind") ?? "";
  const waiting = params.get("waiting") ?? "";
  const sort = params.get("sort") === "old" ? "old" : "new";
  const size = Number(params.get("size")) || 25;
  const page = Number(params.get("page")) || 1;
  const [text, setText] = useState(params.get("q") ?? "");
  const q = useDebounced(text.trim());
  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changes)) { if (value) next.set(name, value); else next.delete(name); }
    if (!("page" in changes)) next.delete("page");
    setParams(next, { replace: true });
  };
  useEffect(() => { if ((params.get("q") ?? "") !== q) set({ q }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [q]);

  const mode = tab ?? "all";
  const query = useQuery({
    queryKey: ["tickets", { mode, kind, waiting, sort, size, page, q }],
    queryFn: () => api.get<TicketPage>("/tickets", { page, pageSize: size, filter: mode, kind: kind || undefined, waiting: waiting || undefined, sort, q: q || undefined }),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
  const data = query.data;
  // Start on "Waiting for me" when something is.
  useEffect(() => { if (tab === null && data && data.mine > 0) set({ tab: "me" }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [data, tab]);
  const filtered = Boolean(q || kind || waiting);

  if (query.isLoading) return <Spinner />;
  const header = <PageHeader eyebrow="Work" title="Tickets" subtitle="Every job that needs a person. Open a ticket to work on it." />;
  if (data && data.all === 0) {
    return <div className="container container--wide page">{header}<Empty title="Nothing needs anyone right now">New requests, repairs, payments and move-outs will appear here.</Empty></div>;
  }
  const search = params.toString();
  return (
    <div className="container container--wide page">
      {header}
      <div className="ticketstats">
        <button type="button" className={`ticketstat ticketstat--lead${mode === "me" && !kind ? " on" : ""}`} onClick={() => set({ tab: "me", kind: "" })}><b>{data?.mine ?? 0}</b><span>Waiting for me</span></button>
        <button type="button" className={`ticketstat${mode === "all" && !kind ? " on" : ""}`} onClick={() => set({ tab: "all", kind: "" })}><b>{data?.all ?? 0}</b><span>All tickets</span></button>
        {KINDS.slice(1).map(([value, label]) => (
          <button key={value} type="button" className={`ticketstat${kind === value ? " on" : ""}`} onClick={() => set({ kind: kind === value ? "" : value, tab: tab ?? "all" })}><b>{data?.kinds[value] ?? 0}</b><span>{label}</span></button>
        ))}
      </div>

      <div className="ticketbar">
        <input type="search" className="input ticketbar__search" placeholder="Search by name, home or title" aria-label="Search tickets" value={text} onChange={(event) => setText(event.target.value)} />
        <select className="input" aria-label="Waiting for" value={waiting} onChange={(event) => set({ waiting: event.target.value })}>
          {WAITING.map(([value, label]) => <option key={value} value={value}>{value ? `Waiting for: ${label}` : "Waiting for: anyone"}</option>)}
        </select>
        <select className="input" aria-label="Sort" value={sort} onChange={(event) => set({ sort: event.target.value === "old" ? "old" : "" })}>
          <option value="new">Newest first</option>
          <option value="old">Oldest first</option>
        </select>
        <select className="input" aria-label="Tickets per page" value={size} onChange={(event) => set({ size: event.target.value === "25" ? "" : event.target.value })}>
          {[25, 50, 100].map((n) => <option key={n} value={n}>{n} per page</option>)}
        </select>
        {(filtered || mode === "me") && <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setText(""); setParams({}, { replace: true }); }}>Clear</button>}
      </div>

      <div className="table-wrap tickettable">
        <table className="table">
          <thead><tr><th>Type</th><th>Ticket</th><th>Home</th><th>Person</th><th>Waiting for</th><th>Progress</th><th>Updated</th></tr></thead>
          <tbody>
            {(data?.items ?? []).map((item) => (
              <tr key={item.key} className="tickettable__row">
                <td data-label="Type"><span className="tickets__type">{item.type}</span></td>
                <td data-label="Ticket"><Link className="tickettable__link" to={{ pathname: `${pathname.replace(/\/$/, "")}/${encodeURIComponent(item.key)}`, search: "" }} state={{ from: search }}>{item.title}</Link></td>
                <td data-label="Home">{item.place}</td>
                <td data-label="Person">{item.who}</td>
                <td data-label="Waiting for">{item.waiting ? <span className={`tickets__wait${item.mine ? " mine" : ""}`}>{item.mine ? "You" : WAITING_TEXT[item.waiting]}</span> : <span className="muted">Done</span>}</td>
                <td data-label="Progress"><span className="ticketdots" title={item.steps[item.stage]}>{item.steps.map((label, index) => <i key={label} className={index < item.stage ? "done" : index === item.stage ? "now" : undefined} />)}<small>{item.steps[Math.min(item.stage, item.steps.length - 1)]}</small></span></td>
                <td data-label="Updated" className="muted">{timeAgo(item.at)}</td>
              </tr>
            ))}
            {data && data.items.length === 0 && <tr><td colSpan={7} className="muted" style={{ padding: 28, textAlign: "center" }}>{filtered ? "No tickets match. Try clearing the filters." : "Nothing is waiting for you."}</td></tr>}
          </tbody>
        </table>
      </div>
      {data && <Pagination page={data.page} totalPages={data.pages} total={data.total} onPage={(next) => set({ page: next > 1 ? String(next) : "" })} />}
    </div>
  );
}
