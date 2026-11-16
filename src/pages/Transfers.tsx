import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { TransferKindTag, TransferStatusTag } from "../components/TransferBits";
import { Empty, PageHeader, Pagination, Spinner } from "../components/ui";
import { formatDate } from "../lib/format";
import { usePageTitle } from "../lib/hooks";
import { nextStep, viewerRole, type Transfer } from "../lib/transferTypes";
import type { Page } from "../lib/types";

export default function Transfers() {
  usePageTitle("Ownership transfers");
  const { user, isStaff } = useAuth();
  const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ["transfers", "mine", page], queryFn: () => api.get<Page<Transfer>>("/transfers", { page, pageSize: 15 }), placeholderData: (previous) => previous });

  return (
    <div className="container page">
      <PageHeader eyebrow="Account" title="Ownership transfers" subtitle="Properties you are handing over, or taking over." />
      <div className="stack">
        {list.isLoading && <Spinner />}
        {list.data && list.data.items.length === 0 && (
          <Empty title="No transfers yet">
            <p>A transfer moves a property from one owner to another, with proof and a check by our team.</p>
            <p style={{ marginTop: 10 }}>To hand over a property you own, open it under <Link className="link" to="/owner/properties">My properties</Link> and choose <b>Transfer ownership</b>. To take over a property, open its listing and choose <b>Claim ownership</b>.</p>
          </Empty>
        )}
        {list.data && list.data.items.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Property</th><th>From</th><th>To</th><th>Status</th><th>Started</th><th></th></tr></thead>
              <tbody>
                {list.data.items.map((transfer) => (
                  <tr key={transfer.id}>
                    <td>
                      <Link to={`/transfers/${transfer.id}`} className="title" style={{ textDecoration: "none" }}>{transfer.property.name}</Link>
                      <br /><span className="muted small">{nextStep(transfer, viewerRole(transfer, user?.id, isStaff))}</span>
                    </td>
                    <td>{transfer.fromOwner.fullName}</td>
                    <td>{transfer.toUser.fullName}</td>
                    <td><TransferKindTag kind={transfer.kind} /> <TransferStatusTag status={transfer.status} /></td>
                    <td className="nowrap">{formatDate(transfer.createdAt)}</td>
                    <td className="right"><Link className="btn btn--sm btn--ghost" to={`/transfers/${transfer.id}`}>{transfer.actions.includes("respond") ? "Answer" : "Open"}</Link></td>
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
