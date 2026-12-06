import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { Inbox, type Task } from "../../components/Inbox";
import { NumberCards, NumberTrio, STATS_DAYS, useOwnerStats } from "../../components/ListingNumbers";
import { Empty, PageHeader, Spinner, StatusTag } from "../../components/ui";
import { usePageTitle } from "../../lib/hooks";
import type { OwnerSummary } from "../../lib/savedTypes";
import type { Page, Property } from "../../lib/types";
import { propertyState } from "./MyProperties";

// The owner's home screen: what needs an answer, how the homes are doing, and the properties themselves.
export default function OwnerDashboard() {
  usePageTitle("Dashboard");
  const summary = useQuery({ queryKey: ["owner", "summary"], queryFn: () => api.get<OwnerSummary>("/owner/summary"), refetchInterval: 60_000 });
  const list = useQuery({ queryKey: ["properties", "mine", "all"], queryFn: () => api.get<Page<Property>>("/properties", { page: 1, pageSize: 100 }), staleTime: 20_000 });
  const stats = useOwnerStats();
  const repairs = useQuery({ queryKey: ["maintenance", "summary", "owner"], queryFn: () => api.get<{ toHandle: number }>("/maintenance/summary"), refetchInterval: 60_000 });

  const items = (list.data?.items ?? []).filter((item) => item.listingStatus !== "Archived");
  const states = items.map((item) => ({ item, kind: propertyState(item).kind }));
  const needsWork = states.filter((entry) => entry.kind === "Rejected" || entry.kind === "Draft");
  const noHomes = states.filter((entry) => entry.kind === "Listed" && entry.item.totalUnits === 0);

  const tasks: Task[] = [
    { to: "/owner/requests", count: summary.data?.pendingRequests ?? 0, hot: true, title: "Renters waiting for your answer", hint: "RentEasy has a checked renter for your home. Accept or decline.", action: "Answer" },
    { to: "/maintenance", count: repairs.data?.toHandle ?? 0, hot: true, title: "Repairs waiting for your agreement", hint: "RentEasy priced a repair above the limit. Agree or decline.", action: "Answer" },
    { to: "/maintenance", count: summary.data?.openMaintenance ?? 0, title: "Problems reported in your homes", hint: "RentEasy is arranging these. You are only asked if the cost is high.", action: "Look" },
    ...needsWork.slice(0, 3).map(({ item, kind }): Task => ({ to: `/list/${item.id}?step=${item.photos.length < 3 ? 2 : 3}`, count: 1, hot: kind === "Rejected", title: kind === "Rejected" ? `${item.name} needs changes` : `Finish ${item.name}`, hint: kind === "Rejected" ? (item.rejectionReason ?? "Read the admin’s note and send it again.") : "Add photos and papers, then send it for review.", action: "Continue" })),
    ...noHomes.slice(0, 2).map(({ item }): Task => ({ to: `/owner/properties/${item.id}?tab=units`, count: 1, title: `Add a home to ${item.name}`, hint: "Renters can only ask for a listed home.", action: "Add" })),
  ];

  return (
    <div className="container page">
      <PageHeader eyebrow="For owners" title="Dashboard" subtitle="What needs you, and how your homes are doing." actions={<Link to="/list" className="btn">List a property</Link>} />
      <div className="stack stack--lg">
        {(summary.isLoading || list.isLoading) && <Spinner />}
        {(summary.data || list.data) && (
          <section className="stack">
            <h2 style={{ fontSize: 24 }}>Needs you</h2>
            <Inbox tasks={tasks} calm="Nothing needs you right now. We will tell you when a renter is ready for your answer." />
          </section>
        )}

        <section className="stack">
          <h2 style={{ fontSize: 24 }}>How people find your homes</h2>
          <div style={{ maxWidth: 560 }}><NumberCards counts={stats.data?.total.recent} days={STATS_DAYS} /></div>
        </section>

        <section className="stack">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 style={{ fontSize: 24 }}>Your properties</h2>
            <Link className="link small" to="/owner/properties">Manage all</Link>
          </div>
          {list.data && items.length === 0 && <Empty title="You have not listed a property yet"><p>Add the details, photos and ownership papers. An admin checks every property before it goes live.</p><p style={{ marginTop: 14 }}><Link to="/list" className="btn">List your first property</Link></p></Empty>}
          {items.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <tbody>
                  {states.map(({ item, kind }) => (
                    <tr key={item.id}>
                      <td><Link to={`/owner/properties/${item.id}`} className="title" style={{ textDecoration: "none" }}>{item.name}</Link><br /><span className="muted small">{item.address.city} · {item.totalUnits} home{item.totalUnits === 1 ? "" : "s"}</span></td>
                      <td><StatusTag value={kind} label={propertyState(item).label} /></td>
                      <td>{item.totalUnits > 0 ? <NumberTrio counts={stats.data?.byProperty[item.id]?.recent} label="30 days" /> : <span className="muted small">-</span>}</td>
                      <td className="right"><Link className="link small" to={`/owner/properties/${item.id}`}>Manage</Link></td>
                    </tr>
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
