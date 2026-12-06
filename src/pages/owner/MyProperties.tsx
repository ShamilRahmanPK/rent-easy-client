import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { KindBadge } from "../../components/KindPicker";
import { NumberCards, NumberTrio, STATS_DAYS, useOwnerStats } from "../../components/ListingNumbers";
import { AsideBar, AsideCard, AsideLinks, AsideRows, AsideSteps, AsideTodo, WithAside, useCount } from "../../components/SidePanel";
import { Alert, Empty, PageHeader, Pagination, Photo, Spinner, StatusTag } from "../../components/ui";
import { KIND_SHORT, formatDate } from "../../lib/format";
import { usePageTitle } from "../../lib/hooks";
import type { OwnerSummary } from "../../lib/savedTypes";
import type { Page, Property } from "../../lib/types";
import "../../styles/saved.css";

export function propertyState(property: Pick<Property, "approvalStatus" | "submittedAt" | "listingStatus">): { label: string; kind: string } {
  if (property.listingStatus === "Archived") return { label: "Archived", kind: "Archived" };
  if (property.approvalStatus === "Approved") return { label: property.listingStatus, kind: property.listingStatus };
  if (property.approvalStatus === "Rejected") return { label: "Needs changes", kind: "Rejected" };
  return property.submittedAt ? { label: "In review", kind: "Pending" } : { label: "Draft", kind: "Draft" };
}

// One short line under the status, saying what the owner can expect or has to do.
function stateHint(property: Property): string {
  const state = propertyState(property);
  if (state.kind === "Archived") return "No longer shown to renters";
  if (state.kind === "Listed") return "Visible to renters";
  if (state.kind === "Hidden") return "Hidden from renters";
  if (state.kind === "Pending") return property.submittedAt ? `Sent for review on ${formatDate(property.submittedAt)}` : "Waiting for review";
  if (state.kind === "Rejected") return property.rejectionReason ? `“${property.rejectionReason.slice(0, 70)}${property.rejectionReason.length > 70 ? "…" : ""}”` : "An admin asked for changes";
  return "Add photos and papers, then submit";
}

// "2 houses, 1 flat" so an owner sees at a glance what they hold.
function holdings(items: Property[]) {
  const counts = { house: 0, flat: 0, building: 0 };
  for (const item of items) counts[item.kind] += 1;
  return (Object.keys(counts) as Array<keyof typeof counts>)
    .filter((kind) => counts[kind] > 0)
    .map((kind) => `${counts[kind]} ${KIND_SHORT[kind].toLowerCase()}${counts[kind] === 1 ? "" : "s"}`)
    .join(" · ");
}

const unitsLabel = (property: Property) => (property.rentMode === "by_room" ? `${property.totalUnits} room${property.totalUnits === 1 ? "" : "s"}` : property.kind === "building" ? `${property.totalUnits} unit${property.totalUnits === 1 ? "" : "s"}` : property.totalUnits);

function PortfolioPanel() {
  const all = useQuery({ queryKey: ["properties", "mine", "all"], queryFn: () => api.get<Page<Property>>("/properties", { page: 1, pageSize: 100 }), staleTime: 20_000 });
  const occupied = useCount("tenancies", "/tenancies", { status: "Active" }) ?? 0;
  const summary = useQuery({ queryKey: ["owner", "summary"], queryFn: () => api.get<OwnerSummary>("/owner/summary"), staleTime: 20_000 });
  const waiting = summary.data?.pendingRequests ?? 0;
  const stats = useOwnerStats();
  const items = (all.data?.items ?? []).filter((item) => item.listingStatus !== "Archived");
  const states = items.map((item) => ({ item, kind: propertyState(item).kind }));
  const count = (kind: string) => states.filter((entry) => entry.kind === kind).length;
  const units = items.reduce((sum, item) => sum + item.totalUnits, 0);
  const rented = Math.min(occupied, units);

  const todo: { text: React.ReactNode; hint?: React.ReactNode }[] = [];
  for (const { item, kind } of states) {
    if (kind === "Rejected") todo.push({ text: <><Link className="link" to={`/list/${item.id}?step=3`}>{item.name}</Link> needs changes</>, hint: item.rejectionReason ?? "Read the admin's note and resubmit" });
    else if (kind === "Draft") todo.push({ text: <>Finish <Link className="link" to={`/list/${item.id}?step=${item.photos.length < 3 ? 2 : 3}`}>{item.name}</Link></>, hint: item.photos.length < 3 ? "Add at least 3 photos" : "Add your ID and ownership papers, then submit" });
    else if (kind !== "Pending" && item.photos.length < 3) todo.push({ text: <>Add photos to <Link className="link" to={`/owner/properties/${item.id}`}>{item.name}</Link></>, hint: "Homes with photos get more offers" });
    else if (kind === "Listed" && item.totalUnits === 0) todo.push({ text: <>Add a home to <Link className="link" to={`/owner/properties/${item.id}`}>{item.name}</Link></>, hint: "Renters can only ask for a listed home" });
  }

  return (
    <>
      <AsideCard eyebrow="Your portfolio" title={all.data ? `${items.length} propert${items.length === 1 ? "y" : "ies"}, ${units} home${units === 1 ? "" : "s"}` : "Your portfolio"}>
        <AsideRows rows={[
          { label: "Listed and visible", value: count("Listed"), tone: count("Listed") ? "ok" : undefined },
          { label: "Waiting for review", value: count("Pending"), tone: count("Pending") ? "warn" : undefined },
          { label: "Drafts to finish", value: count("Draft"), tone: count("Draft") ? "warn" : undefined },
          { label: "Need changes", value: count("Rejected"), tone: count("Rejected") ? "bad" : undefined },
          { label: <Link className="link" to="/owner/requests">Offers waiting</Link>, value: waiting, tone: waiting ? "warn" : undefined },
        ]} />
        {units > 0 && (
          <div style={{ marginTop: 12 }}>
            <AsideBar parts={[{ label: "rented", value: rented, tone: "ok" }, { label: "not rented", value: units - rented, tone: "line" }]} />
          </div>
        )}
      </AsideCard>

      <AsideCard eyebrow="How people find your homes" title="Last 30 days">
        <NumberCards counts={stats.data?.total.recent} days={STATS_DAYS} />
      </AsideCard>

      <AsideCard title="Next steps">
        {todo.length > 0 ? <AsideTodo items={todo.slice(0, 4)} /> : <p className="aside__ok">{items.length === 0 ? "List your first property to get started." : "Everything is up to date."}</p>}
      </AsideCard>

      <AsideCard title="Quick actions">
        <div className="aside__actions">
          <Link className="btn" to="/list">List another property</Link>
          <Link className="btn btn--ghost" to="/transfers">Ownership transfers</Link>
        </div>
        <AsideLinks links={[{ to: "/my-rentals", label: "My rentals" }, { to: "/notifications", label: "Notifications" }]} />
      </AsideCard>

      <AsideCard title="How listing works">
        <AsideSteps steps={[
          { title: "Add the details", text: "Pin the location, add photos, your ID and the ownership papers." },
          { title: "We review it", text: "An admin checks every property, usually within a day or two." },
          { title: "Renters find you", text: "Once approved it is listed. RentEasy talks to renters first and brings you offers." },
        ]} />
      </AsideCard>
    </>
  );
}

export default function MyProperties() {
  usePageTitle("My properties");
  const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ["properties", "mine", page], queryFn: () => api.get<Page<Property>>("/properties", { page, pageSize: 10 }), placeholderData: (previous) => previous });
  const summary = useQuery({ queryKey: ["owner", "summary"], queryFn: () => api.get<OwnerSummary>("/owner/summary"), staleTime: 20_000 });
  const stats = useOwnerStats();

  return (
    <div className="container page">
      <PageHeader eyebrow="For owners" title="My properties" subtitle="List a property, add its units and follow its approval." actions={<Link to="/list" className="btn">List a property</Link>} />
      <WithAside aside={<PortfolioPanel />}>
      {list.isLoading && <Spinner />}
      {list.isError && <Alert>We could not load your properties.</Alert>}
      {list.data && list.data.items.length === 0 && (
        <Empty title="You have not listed a property yet">
          <p>Add the details, photos and ownership papers. An admin reviews every property before it goes live.</p>
          <p style={{ marginTop: 16 }}><Link to="/list" className="btn">List your first property</Link></p>
        </Empty>
      )}
      {list.data && list.data.items.length > 0 && list.data.totalPages === 1 && <p className="muted" style={{ marginBottom: 10 }}>You hold {holdings(list.data.items)}.</p>}
      {list.data && list.data.items.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th style={{ width: 96 }}></th><th>Property</th><th>Status</th><th>Units</th><th>Added</th><th></th></tr></thead>
            <tbody>
              {list.data.items.map((property) => {
                const state = propertyState(property);
                const counts = summary.data?.byProperty[property.id];
                return (
                  <tr key={property.id}>
                    <td><div style={{ width: 80, height: 56, overflow: "hidden" }}><Photo file={property.coverPhoto} alt="" thumb /></div></td>
                    <td><Link to={`/owner/properties/${property.id}`} className="title" style={{ textDecoration: "none" }}>{property.name}</Link><br /><span className="muted small">{property.code} · {property.address.city}</span><div style={{ marginTop: 4 }}><KindBadge kind={property.kind} rentMode={property.rentMode} buildingName={property.buildingName} /></div>
                      {property.totalUnits > 0 && stats.data && <div style={{ marginTop: 6 }}><NumberTrio counts={stats.data.byProperty[property.id]?.recent} label="30 days" /></div>}
                      {counts && (counts.pendingRequests > 0 || counts.openMaintenance > 0) && (
                        <div className="reqpills">
                          {counts.pendingRequests > 0 && <Link className="reqpill reqpill--hot" to={`/owner/requests?propertyId=${property.id}`}>{counts.pendingRequests} offer{counts.pendingRequests === 1 ? "" : "s"} waiting</Link>}
                          {counts.openMaintenance > 0 && <Link className="reqpill" to="/maintenance">{counts.openMaintenance} open maintenance</Link>}
                        </div>
                      )}
                    </td>
                    <td><StatusTag value={state.kind} label={state.label} /><div className="muted small" style={{ marginTop: 4, maxWidth: 190 }}>{stateHint(property)}</div></td>
                    <td>{unitsLabel(property)}</td>
                    <td>{formatDate(property.createdAt)}</td>
                    <td className="right nowrap"><span className="row row--end" style={{ gap: 14 }}>{(state.kind === "Draft" || state.kind === "Rejected") && <Link className="link small" to={`/list/${property.id}?step=${property.photos.length < 3 ? 2 : 3}`}>Continue listing</Link>}<Link className="link small" to={`/owner/properties/${property.id}`}>Manage</Link></span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} total={list.data.total} onPage={setPage} />}
      </WithAside>
    </div>
  );
}
