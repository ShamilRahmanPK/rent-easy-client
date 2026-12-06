import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { Alert, Empty, PageHeader, Spinner } from "../components/ui";
import { formatDate } from "../lib/format";
import { invoiceTag, monthLabel, peso, type MyBills as Bills } from "../lib/financeTypes";
import { usePageTitle } from "../lib/hooks";
import "../styles/finance.css";
import "../styles/staff-case.css";

// A tenant's bills: what is owed, what was paid, and when it is due.
export default function MyBills() {
  usePageTitle("My bills");
  const query = useQuery({ queryKey: ["bills", "mine"], queryFn: () => api.get<Bills>("/bills") });
  return (
    <div className="container page">
      <PageHeader eyebrow="Account" title="My bills" subtitle="Your monthly rent and any other charges for your home." />
      <div className="stack stack--lg">
        {query.isLoading && <Spinner />}
        {query.data && query.data.items.length === 0 && <Empty title="You have no bills yet"><p>Your first bill appears once you are a tenant. Rent bills are made a few days before each month.</p></Empty>}
        {query.data && query.data.items.length > 0 && (
          <>
            <div className="numbers">
              <div className="numbers__card"><b>{peso(query.data.due)}</b><span>Owed now</span></div>
              <div className="numbers__card"><b className={query.data.overdue ? "fin__neg" : undefined}>{query.data.overdue}</b><span>Overdue bills</span></div>
            </div>
            {query.data.overdue > 0 && <Alert kind="warn">You have {query.data.overdue} overdue bill{query.data.overdue === 1 ? "" : "s"}. Paying soon avoids a late fee.</Alert>}
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Bill</th><th>Home</th><th>Due</th><th>Total</th><th>Owed</th><th>State</th><th></th></tr></thead>
                <tbody>
                  {query.data.items.map((invoice) => {
                    const tag = invoiceTag(invoice);
                    return (
                      <tr key={invoice.id}>
                        <td><Link className="title" style={{ textDecoration: "none" }} to={`/my-bills/${invoice.id}`}>{invoice.title}</Link><br /><span className="muted small">{invoice.code}{invoice.period ? ` · ${monthLabel(invoice.period)}` : ""}</span></td>
                        <td>{invoice.home.propertyName}, {invoice.home.unitNumber}</td>
                        <td className="nowrap">{formatDate(invoice.dueDate)}</td>
                        <td className="nowrap">{peso(invoice.total)}</td>
                        <td className="nowrap"><b>{peso(invoice.balance)}</b></td>
                        <td><span className={`tag${tag.tone ? ` tag--${tag.tone}` : ""}`}>{tag.label}</span></td>
                        <td className="right"><Link className="link small" to={`/my-bills/${invoice.id}`}>Open</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
