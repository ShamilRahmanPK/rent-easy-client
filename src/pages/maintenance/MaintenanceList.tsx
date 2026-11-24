import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import ReportProblemButton from "../../components/ReportProblemButton";
import MaintenanceStatusTag from "../../components/MaintenanceStatusTag";
import { Empty, PageHeader, Pagination, Spinner, Tabs } from "../../components/ui";
import { timeAgo } from "../../lib/format";
import { usePageTitle } from "../../lib/hooks";
import { CATEGORY_LABEL, PRIORITY_LABEL, type MaintenanceItem, type MaintenanceSummary } from "../../lib/maintenanceTypes";
import type { Page } from "../../lib/types";
import "../../styles/maintenance.css";

type Role = "" | "tenant" | "owner";

export default function MaintenanceList() {
  usePageTitle("Maintenance");
  const { has, isStaff } = useAuth();
  const isTenant = has("tenant"), isOwner = has("owner");
  const both = !isStaff && isTenant && isOwner;
  const [tab, setTab] = useState("active");
  const [role, setRole] = useState<Role>("");
  const [page, setPage] = useState(1);
  // Someone who is only a tenant, or only an owner, needs no switch; the server already shows the right requests.
  const effectiveRole: Role = both ? role || "tenant" : "";

  const summary = useQuery({ queryKey: ["maintenance", "summary"], queryFn: () => api.get<MaintenanceSummary>("/maintenance/summary") });
  const list = useQuery({
    queryKey: ["maintenance", "list", { tab, role: effectiveRole, page }],
    queryFn: () => api.get<Page<MaintenanceItem>>("/maintenance", { page, pageSize: 15, ...(tab === "all" ? {} : { active: tab === "active" ? "true" : "false" }), ...(effectiveRole ? { role: effectiveRole } : {}) }),
    placeholderData: (previous) => previous,
  });

  const viewing = effectiveRole || (isStaff ? "staff" : isOwner && !isTenant ? "owner" : "tenant");
  const handle = summary.data?.toHandle ?? 0, confirm = summary.data?.toConfirm ?? 0, open = summary.data?.mineOpen ?? 0;

  const empty = {
    tenant: { title: "No problems reported", body: "If something breaks in the home you rent, report it here with a photo. Your owner and the RentEasy team will be told, and you can follow the repair." },
    owner: { title: "Nothing to fix right now", body: "When a tenant reports a problem in one of your homes, it appears here. You can tell them you received it, follow the repair, and mark it as fixed." },
    staff: { title: "No maintenance requests", body: "Problems that tenants report appear here, so the team can see that every one gets an answer." },
  }[viewing as "tenant" | "owner" | "staff"];

  return (
    <div className="container page">
      <PageHeader
        eyebrow={isStaff ? "Admin" : "Your homes"}
        title="Maintenance"
        subtitle={viewing === "owner" ? "Problems your tenants reported, and how each repair is going." : viewing === "staff" ? "Every problem reported by tenants, and how it is going." : "Problems in the home you rent, and how each repair is going."}
        actions={isTenant && !isStaff ? <ReportProblemButton /> : undefined}
      />
      <div className="stack">
        {(handle > 0 || confirm > 0 || open > 0) && (
          <div className="mt-summary">
            {handle > 0 && <span className="mt-pill mt-pill--alert"><b>{handle}</b> {handle === 1 ? "is" : "are"} new and waiting for an answer</span>}
            {confirm > 0 && <span className="mt-pill mt-pill--alert"><b>{confirm}</b> {confirm === 1 ? "is" : "are"} waiting for you to confirm {confirm === 1 ? "it is" : "they are"} fixed</span>}
            {open > 0 && <span className="mt-pill"><b>{open}</b> of your reports {open === 1 ? "is" : "are"} still open</span>}
          </div>
        )}
        <div className="row row--between">
          <Tabs tabs={[{ id: "active", label: "Open" }, { id: "finished", label: "Finished" }, { id: "all", label: "All" }]} value={tab} onChange={(id) => { setTab(id); setPage(1); }} />
          {both && (
            <Tabs tabs={[{ id: "tenant", label: "Problems I reported" }, { id: "owner", label: "Problems in my homes" }]} value={effectiveRole || "tenant"} onChange={(id) => { setRole(id as Role); setPage(1); }} />
          )}
        </div>
        {list.isLoading && <Spinner />}
        {list.data && list.data.items.length === 0 && (
          <Empty title={tab === "finished" ? "Nothing finished yet" : empty.title}>
            <p>{tab === "finished" ? "Requests that are closed or cancelled show up here." : empty.body}</p>
            {tab !== "finished" && viewing === "tenant" && isTenant && <p style={{ marginTop: 14 }}><ReportProblemButton label="Report your first problem" /></p>}
          </Empty>
        )}
        {list.data && list.data.items.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Problem</th><th>Home</th><th>Status</th><th>Last update</th></tr></thead>
              <tbody>
                {list.data.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link className="mt-title" to={`/maintenance/${item.id}`}>{item.title}</Link>
                      <div className="mt-meta">
                        <span>{CATEGORY_LABEL[item.category]}</span>
                        <span>Reported by {item.reportedBy.fullName}</span>
                        {item.photoCount > 0 && <span>{item.photoCount} {item.photoCount === 1 ? "photo" : "photos"}</span>}
                        {item.commentCount > 0 && <span>{item.commentCount} {item.commentCount === 1 ? "message" : "messages"}</span>}
                      </div>
                    </td>
                    <td>{item.property.name}<br /><span className="muted small">Unit {item.unit.unitNumber}</span></td>
                    <td>
                      <span className="row" style={{ gap: 6 }}>
                        {item.priority === "urgent" && <span className="tag tag--urgent">{PRIORITY_LABEL.urgent}</span>}
                        <MaintenanceStatusTag status={item.status} />
                      </span>
                    </td>
                    <td className="nowrap">{timeAgo(item.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} total={list.data.total} onPage={setPage} />}
      </div>
    </div>
  );
}
