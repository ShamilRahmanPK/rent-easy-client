import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "../../api/client";
import { Alert, Empty, PageHeader, Spinner } from "../../components/ui";
import type { Earnings as EarningsData } from "../../lib/caseTypes";
import { formatDate } from "../../lib/format";
import { usePageTitle } from "../../lib/hooks";
import "../../styles/staff-case.css";

const peso = (value: number) => `PHP ${value.toLocaleString("en-PH", { maximumFractionDigits: 0 })}`;
const monthLabel = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

export default function Earnings() {
  usePageTitle("Earnings");
  const query = useQuery({ queryKey: ["cases", "earnings"], queryFn: () => api.get<EarningsData>("/cases/earnings"), retry: false });

  if (query.isLoading) return <Spinner />;
  if (query.isError || !query.data) {
    const denied = query.error instanceof ApiError && query.error.status === 403;
    return (
      <div className="container page">
        <PageHeader eyebrow="Super admin" title="Earnings" />
        <Empty title={denied ? "Only a super admin can see earnings" : "Earnings could not be loaded"}>{denied ? "Ask a super admin if you need these numbers." : "Try again in a moment."}</Empty>
      </div>
    );
  }
  const { totals, byMonth, recentDeals } = query.data;
  const maxFee = Math.max(1, ...byMonth.map((row) => row.fees));

  return (
    <div className="container page">
      <PageHeader eyebrow="Super admin" title="Earnings" subtitle="What RentEasy earned from deals, and the advances it holds." />
      <div className="stack stack--lg">
        <div className="numbers">
          <div className="numbers__card"><b>{peso(totals.serviceFees)}</b><span>Service fees earned</span></div>
          <div className="numbers__card"><b>{totals.dealsCompleted}</b><span>Deals completed</span></div>
          <div className="numbers__card"><b>{peso(totals.heldNow)}</b><span>Advances held now</span></div>
          <div className="numbers__card"><b>{peso(totals.advancesReceived)}</b><span>Advances received</span></div>
          <div className="numbers__card"><b>{peso(totals.refunded)}</b><span>Refunded</span></div>
        </div>
        <Alert kind="ok">Money is recorded by the team by hand for now. “Held now” is the advance you received that is not yet refunded or kept as a service fee, so it should match what you really hold.</Alert>

        <section className="stack">
          <h2 style={{ fontSize: 24 }}>Service fees by month</h2>
          {byMonth.length === 0 && <Empty title="No money recorded yet">Fees appear here when the first deal is completed.</Empty>}
          {byMonth.length > 0 && (
            <>
              <div>
                {byMonth.map((row) => (
                  <div key={row.month} className="earnbar">
                    <span>{monthLabel(row.month)}</span>
                    <span className="earnbar__track"><span className="earnbar__fill" style={{ width: `${(row.fees / maxFee) * 100}%` }} /></span>
                    <b>{peso(row.fees)}</b>
                  </div>
                ))}
              </div>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Month</th><th>Deals</th><th>Service fees</th><th>Advances received</th><th>Refunds</th></tr></thead>
                  <tbody>
                    {byMonth.map((row) => <tr key={row.month}><td>{monthLabel(row.month)}</td><td>{row.deals}</td><td>{peso(row.fees)}</td><td>{peso(row.advances)}</td><td>{peso(row.refunds)}</td></tr>)}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        <section className="stack">
          <h2 style={{ fontSize: 24 }}>Recent deals</h2>
          {recentDeals.length === 0 && <Empty title="No deals completed yet" />}
          {recentDeals.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Renter</th><th>Home</th><th>Fee</th><th>Completed</th><th></th></tr></thead>
                <tbody>
                  {recentDeals.map((deal) => (
                    <tr key={deal.id}><td>{deal.renter}</td><td>{deal.home}</td><td>{peso(deal.fee)}</td><td>{formatDate(deal.completedAt)}</td><td className="right"><Link className="link small" to={`/cases/${deal.id}`}>Open</Link></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
