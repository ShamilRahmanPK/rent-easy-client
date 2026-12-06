import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { AsideCard, AsideSteps, WithAside } from "../../components/SidePanel";
import { useToast } from "../../components/Toast";
import { Alert, Empty, Field, Modal, PageHeader, Pagination, Spinner } from "../../components/ui";
import { PAYMENT_METHOD_LABEL } from "../../lib/caseTypes";
import { formatDate } from "../../lib/format";
import { peso, type MoneyRow } from "../../lib/financeTypes";
import { usePageTitle } from "../../lib/hooks";
import type { Page } from "../../lib/types";
import "../../styles/finance.css";
import "../../styles/staff-case.css";

type State = "unchecked" | "disputed" | "confirmed" | "all";
const CHIPS: { id: State; label: string }[] = [
  { id: "unchecked", label: "To match" },
  { id: "disputed", label: "Disputed" },
  { id: "confirmed", label: "Matched" },
  { id: "all", label: "All" },
];
const KIND_LABEL: Record<MoneyRow["kind"], string> = { rent_payment: "Rent payment", advance: "Advance", refund: "Refund paid out" };
type Result = Page<MoneyRow> & { totals: { in: number; out: number } };
const key = (row: Pick<MoneyRow, "source" | "id">) => `${row.source}:${row.id}`;

// Asks for the statement line the payment was matched to, for one payment or for many.
function ConfirmModal({ rows, onClose, done }: { rows: MoneyRow[]; onClose: () => void; done: () => void }) {
  const toast = useToast();
  const [statement, setStatement] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      if (rows.length === 1) return api.post(`/finance/reconciliation/${rows[0].source}/${rows[0].id}`, { result: "Confirmed", statementRef: statement.trim() });
      return api.post("/finance/reconciliation/bulk", { items: rows.map((row) => ({ source: row.source, id: row.id })), statementRef: statement.trim() });
    },
    onSuccess: () => { toast.success(rows.length === 1 ? "Matched." : `${rows.length} payments matched.`); done(); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  const total = rows.reduce((sum, row) => sum + (row.kind === "refund" ? -row.amount : row.amount), 0);
  return (
    <Modal title={rows.length === 1 ? "Match this payment" : `Match ${rows.length} payments`} onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); if (!statement.trim()) return setError("Say which statement or line you matched it to."); save.mutate(); }}>
        <p className="muted">{rows.length === 1 ? `${rows[0].who}, ${peso(rows[0].amount)}${rows[0].reference ? `, reference ${rows[0].reference}` : ""}.` : `Net amount ${peso(total)}.`} Check it against your statement first.</p>
        {error && <Alert>{error}</Alert>}
        <Field label="Statement or line" hint="For example “GCash Dec 2026, line 14” or “BDO statement 31 Dec”.">{(id) => <input id={id} className="input" autoFocus maxLength={120} value={statement} onChange={(event) => setStatement(event.target.value)} />}</Field>
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button><button className="btn" disabled={save.isPending}>{save.isPending ? "Saving…" : "Confirm the match"}</button></div>
      </form>
    </Modal>
  );
}

export default function Reconcile() {
  usePageTitle("Reconcile");
  const toast = useToast();
  const queryClient = useQueryClient();
  const [state, setState] = useState<State>("unchecked");
  const [source, setSource] = useState<"all" | "rent" | "deal">("all");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Record<string, MoneyRow>>({});
  const [confirming, setConfirming] = useState<MoneyRow[] | null>(null);

  const params = { state, source, page, pageSize: 25 };
  const list = useQuery({ queryKey: ["finance", "reconcile", params], queryFn: () => api.get<Result>("/finance/reconciliation", params), placeholderData: (previous) => previous });
  const refresh = () => { setPicked({}); queryClient.invalidateQueries({ queryKey: ["finance"] }); };
  const mark = useMutation({
    mutationFn: ({ row, result }: { row: MoneyRow; result: "Disputed" | "Unchecked" }) => api.post(`/finance/reconciliation/${row.source}/${row.id}`, { result }),
    onSuccess: (_data, { result }) => { toast.success(result === "Disputed" ? "Marked as disputed. It no longer counts as paid." : "Moved back to “to match”."); refresh(); },
    onError: (caught) => toast.error(errorMessage(caught)),
  });
  const choose = (next: State) => { setState(next); setPage(1); setPicked({}); };
  const chosen = Object.values(picked);
  const rows = list.data?.items ?? [];
  const allOnPage = rows.length > 0 && rows.every((row) => picked[key(row)]);
  const toggleAll = () => setPicked(allOnPage ? {} : Object.fromEntries(rows.map((row) => [key(row), row])));

  const aside = (
    <>
      <AsideCard eyebrow="Helper" title="How to match">
        <AsideSteps steps={[
          { title: "1. Open your statement", text: "Bank, GCash or Maya, for the same dates." },
          { title: "2. Tick what you can see on it", text: "Money in (rent and advances) and money out (refunds) are listed apart, like a statement." },
          { title: "3. Confirm in one go", text: "Name the statement once and confirm every ticked payment. A payment that is not on the statement is marked disputed." },
        ]} />
        <p className="aside__text">A disputed payment does not count as paid, so the tenant’s bill shows it as owed until you sort it out.</p>
      </AsideCard>
      <AsideCard title="On this list">
        <div className="fin__sum" style={{ flexDirection: "column", gap: 6 }}>
          <div><span>Money in </span><b>{peso(list.data?.totals.in ?? 0)}</b></div>
          <div><span>Money out </span><b>{peso(list.data?.totals.out ?? 0)}</b></div>
        </div>
        <p className="aside__text" style={{ marginTop: 10 }}><a className="link" href={`/api/finance/export?state=${state}&source=${source}`}>Download this list (CSV)</a></p>
      </AsideCard>
    </>
  );

  return (
    <div className="container page">
      <PageHeader eyebrow="Accountant" title="Reconcile" subtitle="Match every payment to your bank, GCash or Maya statement." />
      <WithAside aside={aside}>
        <div className="stack">
          <div className="fin__chips" role="group" aria-label="Show">
            {CHIPS.map((chip) => <button key={chip.id} type="button" className="caselist__chip" aria-pressed={state === chip.id} onClick={() => choose(chip.id)}>{chip.label}</button>)}
          </div>
          <div className="row" style={{ gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <select className="select" aria-label="Kind of payment" style={{ width: 210 }} value={source} onChange={(event) => { setSource(event.target.value as typeof source); setPage(1); setPicked({}); }}>
              <option value="all">Rent and deal money</option>
              <option value="rent">Rent payments only</option>
              <option value="deal">Advances and refunds only</option>
            </select>
            {chosen.length > 0 && <button type="button" className="btn" onClick={() => setConfirming(chosen)}>Match {chosen.length} selected</button>}
          </div>
          {list.isLoading && <Spinner />}
          {list.data && rows.length === 0 && <Empty title={state === "unchecked" ? "Everything is matched" : "Nothing here"}>{state === "unchecked" ? "New payments appear here as they are recorded." : "Try another filter."}</Empty>}
          {rows.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th><input type="checkbox" className="fin__select" aria-label="Select all" checked={allOnPage} onChange={toggleAll} /></th><th>Date</th><th>What</th><th>How</th><th>Amount</th><th>State</th><th></th></tr></thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={key(row)}>
                      <td><input type="checkbox" className="fin__select" aria-label={`Select ${row.who}`} checked={Boolean(picked[key(row)])} onChange={() => setPicked((current) => { const next = { ...current }; if (next[key(row)]) delete next[key(row)]; else next[key(row)] = row; return next; })} /></td>
                      <td className="nowrap">{formatDate(row.receivedAt)}</td>
                      <td><b>{KIND_LABEL[row.kind]}</b> · {row.who}<br /><Link className="link small" to={row.link}>{row.what}</Link></td>
                      <td>{PAYMENT_METHOD_LABEL[row.method]}<br /><span className="muted small">{row.reference ?? "no reference"}</span></td>
                      <td className={`nowrap${row.kind === "refund" ? " fin__neg" : ""}`}><b>{row.kind === "refund" ? "-" : ""}{peso(row.amount)}</b></td>
                      <td>
                        <span className={`tag ${row.check === "Confirmed" ? "tag--ok" : row.check === "Disputed" ? "tag--bad" : row.check === "Claimed" ? "tag--pending" : ""}`}>{row.check === "Confirmed" ? "Matched" : row.check === "Disputed" ? "Disputed" : row.check === "Claimed" ? "Tenant says paid" : "To match"}</span>
                        {row.check !== "Unchecked" && row.check !== "Claimed" && <div className="muted small">{row.checkedBy}{row.statementRef ? ` · ${row.statementRef}` : ""}</div>}
                      </td>
                      <td className="right nowrap">
                        <span className="row row--end" style={{ gap: 12 }}>
                          {row.check !== "Confirmed" && <button type="button" className="link small" onClick={() => setConfirming([row])}>Match</button>}
                          {(row.check === "Unchecked" || row.check === "Claimed") && <button type="button" className="link link--danger small" onClick={() => mark.mutate({ row, result: "Disputed" })}>Not on statement</button>}
                          {row.check !== "Unchecked" && row.check !== "Claimed" && <button type="button" className="link small" onClick={() => mark.mutate({ row, result: "Unchecked" })}>Undo</button>}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} total={list.data.total} onPage={setPage} />}
        </div>
      </WithAside>
      {confirming && <ConfirmModal rows={confirming} onClose={() => setConfirming(null)} done={refresh} />}
    </div>
  );
}
