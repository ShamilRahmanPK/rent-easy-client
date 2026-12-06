import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { Inbox, type Task } from "../../components/Inbox";
import { Empty, PageHeader, Spinner } from "../../components/ui";
import { formatDate, timeAgo } from "../../lib/format";
import { usePageTitle } from "../../lib/hooks";
import type { AuditEntry, Page, Property } from "../../lib/types";
import type { Transfer } from "../../lib/transferTypes";

const ACTION_TEXT: Record<string, string> = {
  "property.submit": "submitted a property",
  "property.approve": "approved a property",
  "property.reject": "rejected a property",
  "property.create": "created a property",
  "rent_request.create": "sent a rent request",
  "rent_request.approve": "approved a rent request",
  "rent_request.reject": "rejected a rent request",
  "tenancy.create": "linked a tenant",
  "tenancy.end": "ended a tenancy",
  "user.register": "registered",
  "user.change_status": "changed an account status",
  "user.grant_role": "added a role",
  "user.revoke_role": "removed a role",
  "user.update_profile": "updated their profile",
  "user.upload_id_document": "uploaded an ID document",
  "user.password_change": "changed their password",
  "user.password_reset": "reset their password",
  "user.create_staff": "added an admin",
  "property.update": "edited a property",
  "property.listing": "changed a listing",
  "property.archive": "archived a property",
  "property.add_photos": "added property photos",
  "property.add_documents": "uploaded property documents",
  "unit.create": "added a unit",
  "unit.update": "edited a unit",
  "unit.status": "changed a unit's status",
  "unit.delete": "deleted a unit",
  "unit.add_photos": "added unit photos",
  "file.delete": "removed a file",
  "file.set_cover": "chose a cover photo",
  "announcement.send": "sent an announcement",
  "unit.bulk_create": "added many units at once",
  "transfer.create": "started an ownership transfer",
  "transfer.accept": "accepted an ownership transfer",
  "transfer.decline": "declined an ownership transfer",
  "transfer.approve": "approved an ownership transfer",
  "transfer.reject": "rejected an ownership transfer",
  "transfer.cancel": "cancelled an ownership transfer",
  "transfer.object": "objected to an ownership transfer",
  "transfer.complete": "completed an ownership transfer",
  "transfer.add_documents": "added transfer documents",
  "user.create_tenant": "added a tenant",
};

const describe = (action: string) => ACTION_TEXT[action] ?? action.replace(/[._]/g, " ");

export default function ReviewDesk() {
  usePageTitle("Today");

  const pending = useQuery({ queryKey: ["admin", "queue"], queryFn: () => api.get<Page<Property>>("/properties", { queue: "pending", pageSize: 8 }) });
  const transfers = useQuery({ queryKey: ["admin", "transfers"], queryFn: () => api.get<Page<Transfer>>("/transfers", { queue: "review", pageSize: 1 }) });
  const cases = useQuery({ queryKey: ["cases", "summary"], queryFn: () => api.get<{ waitingOnTeam: number }>("/cases/summary"), refetchInterval: 60_000 });
  const moving = useQuery({ queryKey: ["admin", "moving"], queryFn: () => api.get<{ leaving: number; toSettle: number; renewals: number }>("/tenancies/summary"), refetchInterval: 60_000 });
  const maintenance = useQuery({ queryKey: ["admin", "maintenance"], queryFn: () => api.get<{ toHandle: number }>("/maintenance/summary") });
  const activity = useQuery({ queryKey: ["admin", "activity"], queryFn: () => api.get<Page<AuditEntry>>("/audit-logs", { pageSize: 8 }) });

  return (
    <div className="container page">
      <PageHeader eyebrow="Admin" title="Today" subtitle="What needs the team right now." />
      <div className="stack stack--lg">
        <section className="stack">
          <h2 style={{ fontSize: 24 }}>Needs you</h2>
          <Inbox calm="All clear. Nothing is waiting for the team." tasks={[
            { to: "/admin/cases", count: cases.data?.waitingOnTeam ?? 0, hot: true, title: "Rent requests waiting on the team", hint: "Check the renter, reserve the home, or collect the advance.", action: "Open" },
            { to: "/admin/properties?queue=pending", count: pending.data?.total ?? 0, title: "Properties waiting for review", hint: "Owners submitted these. Oldest first.", action: "Review" },
            { to: "/admin/transfers", count: transfers.data?.total ?? 0, title: "Ownership transfers to check", hint: "A property is changing hands.", action: "Check" },
            { to: "/admin/tenancies", count: moving.data?.toSettle ?? 0, hot: true, title: "Deposits to settle after a move-out", hint: "The tenant has left. List anything kept, so the deposit can go back.", action: "Settle" },
            { to: "/admin/tenancies", count: moving.data?.leaving ?? 0, title: "Tenants moving out soon", hint: "Check the home on the day, then end the tenancy.", action: "Look" },
            { to: "/admin/tenancies", count: moving.data?.renewals ?? 0, title: "Tenants who want to stay", hint: "Confirm the renewal and the new end date.", action: "Renew" },
            { to: "/maintenance", count: maintenance.data?.toHandle ?? 0, title: "Repairs to handle", hint: "Problems reported by tenants.", action: "Look" },
          ] satisfies Task[]} />
        </section>

        <div className="two-col">
          <section className="stack">
            <h2 style={{ fontSize: 24 }}>Waiting for review</h2>
            {pending.isLoading && <Spinner />}
            {pending.data?.items.length === 0 && <Empty title="Nothing is waiting">New submissions will appear here.</Empty>}
            {pending.data && pending.data.items.length > 0 && (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Property</th><th>Owner</th><th>Submitted</th><th></th></tr></thead>
                  <tbody>
                    {pending.data.items.map((property) => (
                      <tr key={property.id}>
                        <td><Link to={`/admin/properties/${property.id}`} className="title" style={{ textDecoration: "none" }}>{property.name}</Link><br /><span className="muted small">{property.address.city} · {property.photos.length} photos</span></td>
                        <td>{property.owner?.fullName}</td>
                        <td className="nowrap">{formatDate(property.submittedAt)}</td>
                        <td className="right"><Link className="btn btn--sm" to={`/admin/properties/${property.id}`}>Review</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {pending.data && pending.data.total > pending.data.items.length && <Link className="link small" to="/admin/properties?queue=pending">See all {pending.data.total} waiting</Link>}
          </section>

          <section className="stack">
            <h2 style={{ fontSize: 24 }}>Recent activity</h2>
            <div className="panel panel--flush">
              {activity.isLoading && <Spinner />}
              {activity.data?.items.map((entry) => (
                <div key={entry.id} className="notif" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
                  <div>
                    <b>{entry.actor?.fullName ?? "System"}</b> {describe(entry.action)}
                    <div className="muted small">{timeAgo(entry.createdAt)}</div>
                  </div>
                </div>
              ))}
              {activity.data?.items.length === 0 && <p className="muted" style={{ padding: 16 }}>No activity yet.</p>}
            </div>
            <Link className="link small" to="/admin/audit">Open the audit log</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
