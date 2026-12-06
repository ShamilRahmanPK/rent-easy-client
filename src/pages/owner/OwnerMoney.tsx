import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { AsideCard, AsideSteps, WithAside } from "../../components/SidePanel";
import { Empty, PageHeader, Spinner } from "../../components/ui";
import { PAYMENT_METHOD_LABEL } from "../../lib/caseTypes";
import { formatDate } from "../../lib/format";
import { monthLabel, peso, type OwnerMoney as Money, type Payout } from "../../lib/financeTypes";
import { usePageTitle } from "../../lib/hooks";
import "../../styles/finance.css";

const money = (value: number) => `${value < 0 ? "-" : ""}${peso(Math.abs(value))}`;

// What RentEasy collected for the owner, what it keeps, and what it paid out.
export default function OwnerMoney() {
  usePageTitle("Money");
  const query = useQuery({ queryKey: ["owner", "money"], queryFn: () => api.get<Money>("/owner/money"), refetchInterval: 60_000 });
  if (query.isLoading) return <Spinner />;
  const data = query.data;
  if (!data) return <div className="container page"><Empty title="Your money page could not be loaded">Try again in a moment.</Empty></div>;
  const way = data.onItsWay;

  return (
    <div className="container page">
      <PageHeader eyebrow="For owners" title="Money" subtitle={`RentEasy collects the rent from your tenants and pays you on the ${data.payoutDay}th of each month, for the month before.`} />
      <WithAside aside={<AsideCard eyebrow="Helper" title="How you are paid"><AsideSteps steps={[
        { title: "1. Your tenant pays RentEasy", text: "Tenants never pay you directly. Every payment is checked against our bank, GCash or Maya statement." },
        { title: "2. We take our fee", text: data.feeText ? `RentEasy keeps ${data.feeText}.` : "RentEasy’s fee will be shown here once it is set." },
        { title: "3. You are paid monthly", text: "Any repair RentEasy paid for you is taken off and listed. You get a statement for every payout." },
      ]} /></AsideCard>}>
        <div className="stack stack--lg">
          <div className="numbers">
            <div className="numbers__card"><b>{peso(way.net)}</b><span>On its way to you</span></div>
            <div className="numbers__card"><b>{peso(data.waitingForCheck)}</b><span>Paid by tenants, being checked</span></div>
            <div className="numbers__card"><b>{peso(data.paidTotal)}</b><span>Paid to you so far</span></div>
          </div>
          {way.net > 0 && (
            <p className="muted">Rent matched so far: {peso(way.rent)}, RentEasy’s fee {money(way.fee)}{way.adjustments !== 0 ? `, repairs and costs ${money(way.adjustments)}` : ""}. This is paid on the next payout day.</p>
          )}
          <section className="stack">
            <h2 style={{ fontSize: 24 }}>Your payouts</h2>
            {data.payouts.length === 0 ? <Empty title="No payout yet">Your first payout appears here after the next payout day.</Empty> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Month</th><th>Rent</th><th>Fee</th><th>Costs</th><th>Paid to you</th><th></th></tr></thead>
                  <tbody>
                    {data.payouts.map((payout) => (
                      <tr key={payout.id}>
                        <td><b>{monthLabel(payout.period)}</b><br /><span className="muted small">Paid {formatDate(payout.paidAt)}</span></td>
                        <td>{peso(payout.rent)}</td><td>{money(payout.fee)}</td><td>{money(payout.adjustments)}</td><td><b>{peso(payout.net)}</b></td>
                        <td className="right"><Link className="link small" to={`/owner/money/${payout.id}`}>Statement</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </WithAside>
    </div>
  );
}

export function OwnerStatement() {
  const { id = "" } = useParams();
  usePageTitle("Statement");
  const query = useQuery({ queryKey: ["owner", "money", id], queryFn: () => api.get<Payout>(`/owner/money/${id}`), retry: false });
  if (query.isLoading) return <Spinner />;
  const payout = query.data;
  if (!payout) return <div className="container page"><Empty title="Statement not found">It may belong to someone else.</Empty></div>;
  return (
    <div className="container page">
      <p className="small" style={{ marginBottom: 12 }}><Link className="link" to="/owner/money">← Money</Link></p>
      <PageHeader eyebrow={payout.code} title={`Statement for ${monthLabel(payout.period)}`} subtitle={`Paid ${formatDate(payout.paidAt)} by ${payout.method ? PAYMENT_METHOD_LABEL[payout.method] : "transfer"}, reference ${payout.reference}.`} />
      <div className="table-wrap">
        <table className="fin__lines">
          <thead><tr><th>What</th><th className="right">Amount</th></tr></thead>
          <tbody>
            {payout.lines.map((line) => <tr key={line.id}><td>{line.label}</td><td className={`right${line.amount < 0 ? " fin__neg" : ""}`}>{money(line.amount)}</td></tr>)}
            <tr className="fin__total"><td>Paid to you</td><td className="right">{peso(payout.net)}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="muted small" style={{ marginTop: 14 }}>Rent is what your tenants paid and RentEasy matched to its statement. Questions about a line? Contact the RentEasy team and quote {payout.code}.</p>
    </div>
  );
}
