import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { TransferKindTag, TransferStatusTag } from "../../components/TransferBits";
import { Empty, PageHeader, Pagination, Spinner, Tabs } from "../../components/ui";
import { formatDate } from "../../lib/format";
import { usePageTitle } from "../../lib/hooks";
import type { Transfer } from "../../lib/transferTypes";
import type { Page } from "../../lib/types";

export default function AdminTransfers() {
  usePageTitle("Ownership transfers");
  const [tab, setTab] = useState("review");
  const [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: ["transfers", "admin", tab, page],
    queryFn: () => api.get<Page<Transfer>>("/transfers", { queue: tab === "review" ? "review" : undefined, page, pageSize: 15 }),
    placeholderData: (previous) => previous,
  });

  return (
    <div className="container page">
      <PageHeader eyebrow="Admin" title="Ownership transfers" subtitle="Check the proof, then approve or reject. Whole buildings need a super admin." />
      <div className="stack">
        <Tabs tabs={[{ id: "review", label: "To review" }, { id: "all", label: "All" }]} value={tab} onChange={(id) => { setTab(id); setPage(1); }} />
        {list.isLoading && <Spinner />}
        {list.data && list.data.items.length === 0 && <Empty title={tab === "review" ? "Nothing to review" : "No transfers yet"}>Transfers that are ready for a decision will appear here.</Empty>}
        {list.data && list.data.items.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Property</th><th>From</th><th>To</th><th>Type</th><th>Status</th><th>Started</th><th></th></tr></thead>
              <tbody>
                {list.data.items.map((transfer) => (
                  <tr key={transfer.id}>
                    <td>
                      <Link to={`/transfers/${transfer.id}`} className="title" style={{ textDecoration: "none" }}>{transfer.property.name}</Link>
                      <br /><span className="muted small">{transfer.property.city}{transfer.requiresSuperAdmin ? " · whole building" : ""}</span>
                    </td>
                    <td>{transfer.fromOwner.fullName}</td>
                    <td>{transfer.toUser.fullName}</td>
                    <td><TransferKindTag kind={transfer.kind} /></td>
                    <td><TransferStatusTag status={transfer.status} />{transfer.overdue && <> <span className="tag tag--pending">Overdue</span></>}</td>
                    <td className="nowrap">{formatDate(transfer.createdAt)}</td>
                    <td className="right"><Link className="btn btn--sm" to={`/transfers/${transfer.id}`}>{transfer.actions.includes("approve") || transfer.actions.includes("reject") ? "Review" : "Open"}</Link></td>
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
