import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { AsideCard, AsideSteps, WithAside } from "../../components/SidePanel";
import { Empty, PageHeader, Pagination, Spinner, StatusTag } from "../../components/ui";
import { STAGE_LABEL, WAITING_LABEL, type CaseItem } from "../../lib/caseTypes";
import { formatDate, timeAgo } from "../../lib/format";
import { useDebounced, usePageTitle } from "../../lib/hooks";
import type { Page } from "../../lib/types";
import "../../styles/staff-case.css";

interface Summary { open: number; unassigned: number; waitingOnTeam: number; mine: number; reserved: number }

type Filter = "needs" | "renter" | "owner" | "none" | "mine" | "finished" | "all";
const CHIPS: { id: Filter; label: string }[] = [
  { id: "needs", label: "Needs us" },
  { id: "renter", label: "Waiting for renter" },
  { id: "owner", label: "Waiting for owner" },
  { id: "none", label: "Unassigned" },
  { id: "mine", label: "Mine" },
  { id: "all", label: "All open" },
  { id: "finished", label: "Finished" },
];

const DAY = 24 * 60 * 60 * 1000;

export default function Cases() {
  usePageTitle("Rental cases");
  // The accountant sees every case for its money, but does not run the deals, so the admin filters are left out.
  const { isStaff } = useAuth();
  const [filter, setFilter] = useState<Filter>(isStaff ? "needs" : "all");
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [page, setPage] = useState(1);

  const summary = useQuery({ queryKey: ["cases", "summary"], queryFn: () => api.get<Summary>("/cases/summary"), refetchInterval: 60_000 });
  const params = {
    view: filter === "finished" ? "closed" : "open",
    waitingOn: filter === "needs" ? "team" : filter === "renter" ? "renter" : filter === "owner" ? "owner" : undefined,
    assigned: filter === "none" ? "none" : filter === "mine" ? "me" : undefined,
    q: q || undefined,
    page,
    pageSize: 15,
  };
  const list = useQuery({ queryKey: ["cases", "list", params], queryFn: () => api.get<Page<CaseItem>>("/cases", params), placeholderData: (previous) => previous });
  const pick = (id: Filter) => { setFilter(id); setPage(1); };

  const aside = !isStaff ? (
    <AsideCard eyebrow="Helper" title="Money in a case">
      <AsideSteps steps={[
        { title: "Advance", text: "The renter pays an advance to hold the home. An admin records it, and you match it to the statement." },
        { title: "Service fee", text: "When the deal is complete the fee is kept from the advance, and the rest pays the first month’s rent bill." },
        { title: "Refund", text: "If the deal falls through an admin asks for a refund. You approve it in Approvals once you have paid." },
      ]} />
    </AsideCard>
  ) : (
    <>
      <AsideCard eyebrow="Helper" title="How a case moves">
        <AsideSteps
          steps={[
            { title: "1. Take it", text: "A new request waits for you. Take it so the renter knows who is looking after it." },
            { title: "2. Talk to the renter", text: "Ask about move-in date, people, pets and work. Check their ID. They press “I want this home” when ready." },
            { title: "3. Hold it, ask the owner", text: "Record the advance to hold the home, then send the owner a short offer with no contact details." },
            { title: "4. Owner answers", text: "If they are slow, remind them in the Owner conversation. If they say no, tell the renter." },
            { title: "5. Complete or close", text: "Complete the deal to make the tenant and the lease. Or close it and refund any advance." },
          ]}
        />
      </AsideCard>
    </>
  );

  return (
    <div className="container page">
      <PageHeader eyebrow={isStaff ? "Admin" : "Accountant"} title={isStaff ? "Rental cases" : "Deal money"} subtitle={isStaff ? "Every rent request, from the first message to the signed lease." : "Every rent request with the advance held and any refund. Open one to see its payments."} />
      {isStaff && <div className="numbers" style={{ marginBottom: 20 }}>
        <div className="numbers__card"><b>{summary.data?.open ?? "-"}</b><span>Open cases</span></div>
        <div className="numbers__card"><b>{summary.data?.waitingOnTeam ?? "-"}</b><span>Need the team</span></div>
        <div className="numbers__card"><b>{summary.data?.unassigned ?? "-"}</b><span>Not taken yet</span></div>
        <div className="numbers__card"><b>{summary.data?.mine ?? "-"}</b><span>Waiting on me</span></div>
        <div className="numbers__card"><b>{summary.data?.reserved ?? "-"}</b><span>Homes held</span></div>
      </div>}
      <WithAside aside={aside}>
        <div className="stack">
          <div className="caselist__chips">
            {CHIPS.filter((chip) => isStaff || chip.id === "all" || chip.id === "finished").map((chip) => <button key={chip.id} type="button" className="caselist__chip" aria-pressed={filter === chip.id} onClick={() => pick(chip.id)}>{chip.label}</button>)}
          </div>
          <div className="field grow">
            <label htmlFor="case-search" className="sr-only">Search</label>
            <input id="case-search" className="input" placeholder="Search by renter, home or property" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          </div>
          {list.isLoading && <Spinner />}
          {list.data && list.data.items.length === 0 && <Empty title="Nothing here">{filter === "needs" ? "No case is waiting for the team. Well done." : "No case matches."}</Empty>}
          {list.data && list.data.items.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Home</th><th>Renter</th><th>Stage</th><th>Looked after by</th><th>Money</th><th>Last activity</th><th></th></tr></thead>
                <tbody>
                  {list.data.items.map((item) => {
                    const late = item.waitingOn === "team" && Date.now() - new Date(item.lastActivityAt).getTime() > DAY;
                    return (
                      <tr key={item.id}>
                        <td><span className="title">{item.property.name}</span><br /><span className="muted small">Unit {item.unit.unitNumber}</span></td>
                        <td>{item.renterName}{item.moveInDate && <><br /><span className="muted small">Moving {formatDate(item.moveInDate)}</span></>}</td>
                        <td>
                          <StatusTag value={item.status === "Pending" ? "Pending" : item.status} label={item.status === "Pending" ? STAGE_LABEL[item.stage] : item.status === "Approved" ? "Rented" : "Closed"} />
                          {item.status === "Pending" && item.waitingOn && <><br /><span className="muted small">{WAITING_LABEL[item.waitingOn]}</span>{late && <span className="caselist__late">Waiting 1d+</span>}</>}
                        </td>
                        <td>{item.assignedAdmin?.name ?? <span className="muted">Not taken</span>}</td>
                        <td className="nowrap">
                          {item.held ? <>PHP {item.held.toLocaleString("en-PH")}<br /></> : null}
                          {item.reservedUntil && <span className="muted small">Held until {formatDate(item.reservedUntil)}</span>}
                          {!item.held && !item.reservedUntil && <span className="muted">-</span>}
                        </td>
                        <td className="nowrap">{timeAgo(item.lastActivityAt)}</td>
                        <td className="right"><Link className="link small" to={`/cases/${item.id}`}>Open</Link></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} total={list.data.total} onPage={setPage} />}
        </div>
      </WithAside>
    </div>
  );
}
