import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, errorMessage } from "../../api/client";
import { AsideCard, AsideSteps, WithAside } from "../../components/SidePanel";
import { useToast } from "../../components/Toast";
import { ConfirmModal, Empty, PageHeader, Spinner } from "../../components/ui";
import { currentMonth, monthLabel, peso, type FinanceOverview as Overview, type FinanceSummary } from "../../lib/financeTypes";
import { usePageTitle } from "../../lib/hooks";
import "../../styles/finance.css";
import "../../styles/staff-case.css";

export default function FinanceOverview() {
  usePageTitle("Finance");
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState<"month" | "fees" | null>(null);
  const overview = useQuery({ queryKey: ["finance", "overview"], queryFn: () => api.get<Overview>("/finance/overview"), refetchInterval: 60_000 });
  const summary = useQuery({ queryKey: ["finance", "summary"], queryFn: () => api.get<FinanceSummary>("/finance/summary"), refetchInterval: 60_000 });

  const run = useMutation<{ created?: number; charged?: number; amount?: number }>({
    mutationFn: () => (confirm === "month" ? api.post("/finance/invoices/generate", { period: currentMonth() }) : api.post("/finance/invoices/late-fees")),
    onSuccess: (result) => {
      if (confirm === "month") toast.success((result.created ?? 0) > 0 ? `${result.created} bill${result.created === 1 ? "" : "s"} made for this month.` : "Every tenant already has this month's bill.");
      else toast.success((result.charged ?? 0) > 0 ? `Late fee added to ${result.charged} bill${result.charged === 1 ? "" : "s"} (${peso(result.amount ?? 0)}).` : "No bill is past its grace days without a late fee.");
      setConfirm(null);
      queryClient.invalidateQueries({ queryKey: ["finance"] });
    },
    onError: (caught) => { toast.error(errorMessage(caught)); setConfirm(null); },
  });

  if (overview.isLoading) return <Spinner />;
  if (overview.isError || !overview.data) return <div className="container page"><Empty title="The books could not be loaded">Try again in a moment.</Empty></div>;
  const data = overview.data;
  const top = Math.max(1, ...data.byMonth.map((row) => Math.max(row.billed, row.collected)));
  const s = summary.data;

  const attention = [
    { to: "/finance/approvals", hot: (s?.toApprove ?? 0) > 0, title: `${s?.toApprove ?? 0} refund${s?.toApprove === 1 ? "" : "s"} waiting for your approval`, text: data.refundsAwaiting.count > 0 ? `${peso(data.refundsAwaiting.amount)} to pay out` : "Nothing waiting" },
    { to: "/finance/reconcile", hot: (s?.toReconcile ?? 0) > 0, title: `${s?.toReconcile ?? 0} payment${s?.toReconcile === 1 ? "" : "s"} not matched to a statement`, text: (s?.disputed ?? 0) > 0 ? `${s?.disputed} disputed` : "Match them against your bank, GCash or Maya statement" },
    { to: "/finance/payouts", hot: (s?.payoutsToPay ?? 0) > 0, title: `${s?.payoutsToPay ?? 0} owner payout${s?.payoutsToPay === 1 ? "" : "s"} ready to pay`, text: "Rent that was matched to the statement, less RentEasy’s fee" },
    { to: "/finance/deposits", hot: (s?.depositsToReturn ?? 0) > 0, title: `${s?.depositsToReturn ?? 0} deposit${s?.depositsToReturn === 1 ? "" : "s"} to return`, text: "Tenants who moved out are owed their deposit within 14 days" },
    { to: "/finance/invoices?status=overdue", hot: data.overdue.count > 0, title: `${data.overdue.count} overdue bill${data.overdue.count === 1 ? "" : "s"}`, text: data.overdue.count > 0 ? `${peso(data.overdue.amount)} not paid on time` : "Everyone is up to date" },
    { to: "/finance/invoices?status=open", hot: false, title: `${data.dueSoon.count} bill${data.dueSoon.count === 1 ? "" : "s"} due in the next 7 days`, text: peso(data.dueSoon.amount) },
  ];

  const aside = (
    <>
      <AsideCard eyebrow="Helper" title="A month in the books">
        <AsideSteps steps={[
          { title: "1. Bills go out", text: "Each tenant gets one bill a month, made ahead of time. You can add services or a discount as a visible line." },
          { title: "2. Payments come in", text: "Record each payment with its bank, GCash or Maya reference. A partly paid bill stays open." },
          { title: "3. Match to the statement", text: "In Reconcile, confirm every payment against the statement. Mark the ones that do not match as disputed." },
          { title: "4. Chase and charge", text: "Send a reminder, then add the late fee once the grace days pass. Refunds asked for by admins wait for your approval." },
          { title: "5. Pay the owners", text: "Once a month, rent matched to the statement is added up for each owner, less RentEasy’s fee. Check it, pay the owner, and record the reference." },
        ]} />
      </AsideCard>
      <AsideCard title="Quick actions">
        <div className="aside__actions">
          <button type="button" className="btn" onClick={() => setConfirm("month")}>Make this month’s bills</button>
          <button type="button" className="btn btn--ghost" onClick={() => setConfirm("fees")}>Add late fees</button>
          <a className="btn btn--ghost" href="/api/finance/export?state=all">Download payments (CSV)</a>
        </div>
      </AsideCard>
    </>
  );

  return (
    <div className="container page">
      <PageHeader eyebrow="Accountant" title="Finance" subtitle={`Rent, bills, refunds and matching, for ${monthLabel(data.month)}.`} />
      <WithAside aside={aside}>
        <div className="stack stack--lg">
          <div className="numbers">
            <div className="numbers__card"><b>{peso(data.billedThisMonth)}</b><span>Billed this month</span></div>
            <div className="numbers__card"><b>{peso(data.collectedThisMonth)}</b><span>Collected this month</span></div>
            <div className="numbers__card"><b>{peso(data.outstanding)}</b><span>Still owed ({data.outstandingCount} bills)</span></div>
            <div className="numbers__card"><b className={data.overdue.count ? "fin__neg" : undefined}>{peso(data.overdue.amount)}</b><span>Overdue ({data.overdue.count})</span></div>
            <div className="numbers__card"><b>{peso(data.dealFeesThisMonth)}</b><span>Deal fees this month</span></div>
            <div className="numbers__card"><b>{peso(data.advancesHeld)}</b><span>Advances held for renters</span></div>
          </div>

          <section className="stack">
            <h2 style={{ fontSize: 24 }}>Needs you</h2>
            <div className="fin__attention">
              {attention.map((item) => (
                <Link key={item.to} to={item.to} className={item.hot ? "is-hot" : undefined}><b>{item.title}</b><span className="muted small">{item.text}</span></Link>
              ))}
            </div>
          </section>

          <section className="stack">
            <h2 style={{ fontSize: 24 }}>Billed and collected</h2>
            <div className="fin__legend"><span><i className="fin__dot" style={{ background: "var(--brass-soft, #eadfc6)" }} />Billed</span><span><i className="fin__dot" style={{ background: "var(--green)" }} />Collected</span></div>
            <div className="fin__bars">
              {data.byMonth.map((row) => (
                <div key={row.month} className="fin__bar">
                  <span>{monthLabel(row.month)}</span>
                  <span className="fin__track"><span className="fin__billed" style={{ width: `${(row.billed / top) * 100}%` }} /><span className="fin__paid" style={{ width: `${(row.collected / top) * 100}%` }} /></span>
                  <b>{peso(row.collected)} <span className="muted small">of {peso(row.billed)}</span></b>
                </div>
              ))}
            </div>
            <p className="muted small">Collected counts payments by the day they were received, so it can pass what was billed in a month when late rent comes in.</p>
          </section>
        </div>
      </WithAside>
      {confirm && (
        <ConfirmModal
          title={confirm === "month" ? `Make the bills for ${monthLabel(currentMonth())}?` : "Add late fees?"}
          message={confirm === "month" ? "Every active tenant without a bill for this month gets one, with rent and association dues. Bills already made are left alone. Each tenant is told." : "Every monthly bill that is past its grace days and has no late fee yet gets one, once. Each tenant is told."}
          confirmLabel={confirm === "month" ? "Make the bills" : "Add the late fees"}
          busy={run.isPending}
          onConfirm={() => run.mutate()}
          onClose={() => setConfirm(null)}
        />
      )}
    </div>
  );
}
