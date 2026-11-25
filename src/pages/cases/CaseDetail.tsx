import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/client";
import { Empty, PageHeader, Spinner, StatusTag } from "../../components/ui";
import { STAGE_LABEL, STAGE_STEPS, WAITING_LABEL, type CaseDetailData, type CaseStage } from "../../lib/caseTypes";
import { formatDate } from "../../lib/format";
import { usePageTitle } from "../../lib/hooks";
import OwnerCaseView from "./OwnerCaseView";
import RenterCaseView from "./RenterCaseView";
import StaffCaseView from "./StaffCaseView";
import "../../styles/cases.css";

// The one page for a rental case. The same address shows a different view to the renter, the owner and the RentEasy team.
export default function CaseDetail() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["case", id], queryFn: () => api.get<CaseDetailData>(`/cases/${id}`), retry: false, refetchInterval: 30_000 });
  usePageTitle("Rental case");

  if (query.isLoading) return <Spinner />;
  if (query.isError || !query.data) {
    return <div className="container page"><Empty title="This request was not found"><p>It may belong to someone else, or it no longer exists.</p></Empty></div>;
  }
  const data = query.data;
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["case", id] });
    queryClient.invalidateQueries({ queryKey: ["cases"] });
    queryClient.invalidateQueries({ queryKey: ["admin"] });
    queryClient.invalidateQueries({ queryKey: ["owner"] });
  };
  const back = data.view === "staff" ? { to: "/admin/cases", label: "All cases" } : data.view === "owner" ? { to: "/owner/requests", label: "Offers" } : { to: "/my-rentals", label: "My rentals" };
  const open = data.status === "Pending";
  const stageIndex = STAGE_STEPS.findIndex((step) => step.key === (data.stage === "OwnerDeclined" ? "OfferedToOwner" : data.stage));
  const showSteps = data.view !== "owner";

  return (
    <div className="container page">
      <p className="small" style={{ marginBottom: 12 }}><Link className="link" to={back.to}>← {back.label}</Link></p>
      <PageHeader
        eyebrow={`${data.property.code} · ${data.unit.code}`}
        title={`${data.property.name}, ${data.unit.unitNumber}`}
        subtitle={`${data.property.city} · PHP ${data.unit.monthlyRent.toLocaleString("en-PH")} a month`}
        actions={
          <>
            <StatusTag value={open ? "Pending" : data.status} label={open ? STAGE_LABEL[data.stage as CaseStage] : data.status === "Approved" ? "Rented" : "Closed"} />
            {open && data.waitingOn && <span className="tag tag--brand">{WAITING_LABEL[data.waitingOn]}</span>}
            {data.reservedUntil && open && <span className="tag tag--ok">Reserved until {formatDate(data.reservedUntil)}</span>}
          </>
        }
      />
      {showSteps && (
        <ol className="casesteps" aria-label="Progress">
          {STAGE_STEPS.map((step, index) => {
            const done = data.stage === "Completed" || index < stageIndex;
            const current = open && index === stageIndex;
            return (
              <li key={step.key} className={`casestep${done ? " is-done" : ""}${current ? " is-current" : ""}${!open && data.status !== "Approved" ? " is-closed" : ""}`}>
                <span className="casestep__dot">{done ? "✓" : index + 1}</span>
                <span>{step.label}</span>
              </li>
            );
          })}
        </ol>
      )}
      {data.view === "renter" && <RenterCaseView data={data} refresh={refresh} />}
      {data.view === "owner" && <OwnerCaseView data={data} refresh={refresh} />}
      {data.view === "staff" && <StaffCaseView data={data} refresh={refresh} />}
    </div>
  );
}
