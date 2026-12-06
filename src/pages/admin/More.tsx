import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { Hub } from "../../components/Inbox";
import { PageHeader } from "../../components/ui";
import { usePageTitle } from "../../lib/hooks";
import type { Page } from "../../lib/types";

// The areas used now and then. They live here so the menu can stay short.
export default function More() {
  usePageTitle("More");
  const { isSuperAdmin } = useAuth();
  const transfers = useQuery({ queryKey: ["admin", "transfers"], queryFn: () => api.get<Page<unknown>>("/transfers", { queue: "review", pageSize: 1 }) });
  const maintenance = useQuery({ queryKey: ["admin", "maintenance"], queryFn: () => api.get<{ toHandle: number }>("/maintenance/summary") });

  return (
    <div className="container page">
      <PageHeader eyebrow="Admin" title="More" subtitle="Everything else the team looks after." />
      <div className="stack stack--lg">
        <section className="stack">
          <h2 style={{ fontSize: 24 }}>Looking after homes</h2>
          <Hub items={[
            { to: "/admin/tenancies", title: "Tenancies", text: "Who lives where. Add a tenant, or end a tenancy." },
            { to: "/maintenance", title: "Repairs", text: "Problems reported by tenants.", count: maintenance.data?.toHandle },
            { to: "/admin/transfers", title: "Ownership transfers", text: "Handovers and claims of properties to check.", count: transfers.data?.total },
          ]} />
        </section>
        <section className="stack">
          <h2 style={{ fontSize: 24 }}>Telling people</h2>
          <Hub items={[
            { to: "/admin/announcements", title: "Announcements", text: "Send a message to all owners, all tenants, or everyone." },
            { to: "/admin/audit", title: "Activity log", text: "Who did what, and when." },
          ]} />
        </section>
        {isSuperAdmin && (
          <section className="stack">
            <h2 style={{ fontSize: 24 }}>Money and settings</h2>
            <Hub items={[
              { to: "/finance", title: "Finance", text: "Bills, payments, matching to statements and refunds." },
              { to: "/admin/earnings", title: "Earnings", text: "Service fees earned and advances held." },
              { to: "/admin/settings", title: "Settings", text: "Fees, email, wording and general settings." },
            ]} />
          </section>
        )}
      </div>
    </div>
  );
}
