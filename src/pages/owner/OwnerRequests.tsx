import { useSearchParams } from "react-router-dom";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../api/client";
import { AsideCard, AsideSteps, WithAside } from "../../components/SidePanel";
import { Alert, Empty, PageHeader, Pagination, Spinner, StatusTag, Tabs } from "../../components/ui";
import { formatDate, formatMoney } from "../../lib/format";
import { useCurrency } from "../../lib/currency";
import { usePageTitle } from "../../lib/hooks";
import type { OwnerRequest } from "../../lib/savedTypes";
import type { Page, Property } from "../../lib/types";
import "../../styles/saved.css";

const TABS = [
  { id: "Pending", label: "Pending" },
  { id: "Approved", label: "Approved" },
  { id: "Rejected", label: "Rejected" },
  { id: "all", label: "All" },
];

const memberSince = (value: string) => new Date(value).toLocaleDateString("en-GB", { month: "short", year: "numeric" });

export default function OwnerRequests() {
  usePageTitle("Requests on your homes");
  const currency = useCurrency();
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const status = params.get("status") ?? "Pending";
  const propertyId = params.get("propertyId") ?? "";

  const change = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setPage(1);
    setParams(next, { replace: true });
  };

  // The same list the property screens use, so it is usually already loaded.
  const properties = useQuery({ queryKey: ["properties", "mine", "all"], queryFn: () => api.get<Page<Property>>("/properties", { page: 1, pageSize: 100 }), staleTime: 20_000 });
  const list = useQuery({
    queryKey: ["owner", "requests", { status, propertyId, page }],
    queryFn: () => api.get<Page<OwnerRequest>>("/owner/requests", { status: status === "all" ? undefined : status, propertyId: propertyId || undefined, page, pageSize: 15 }),
    placeholderData: (previous) => previous,
  });

  return (
    <div className="container page">
      <PageHeader eyebrow="For owners" title="Requests on your homes" subtitle="Who is interested in renting your homes." />
      <Alert kind="ok">
        Renters ask through RentEasy. Our team checks every request and links the tenant, so you never need to answer one yourself. For privacy, a renter&rsquo;s phone number and email are never shown here.
      </Alert>
      <div style={{ marginTop: 18 }}>
        <WithAside
          aside={
            <>
              <AsideCard eyebrow="What happens next" title="How a request works">
                <AsideSteps steps={[
                  { title: "A renter asks", text: "They send a request for one of your homes and tell us when they would like to move in." },
                  { title: "We check it", text: "Our team confirms the renter has a verified account and ID on file." },
                  { title: "We link the tenant", text: "When it is approved the home is marked as rented, and you are told." },
                ]} />
              </AsideCard>
              <AsideCard title="Good to know">
                <p className="aside__text">A &ldquo;Verified&rdquo; tag means the renter confirmed their email and added an ID. Their documents are kept private by RentEasy.</p>
                <Link className="link small" to="/owner/properties">Back to My properties</Link>
              </AsideCard>
            </>
          }
        >
          <div className="stack">
            <div className="row row--between" style={{ alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
              <Tabs tabs={TABS} value={status} onChange={(id) => change({ status: id === "Pending" ? undefined : id })} />
              <div className="field" style={{ minWidth: 220 }}>
                <label htmlFor="req-property">Property</label>
                <select id="req-property" className="select" value={propertyId} onChange={(event) => change({ propertyId: event.target.value || undefined })}>
                  <option value="">All my properties</option>
                  {properties.data?.items.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
                </select>
              </div>
            </div>

            {list.isLoading && <Spinner />}
            {list.isError && <Alert>We could not load the requests. Please try again in a moment.</Alert>}
            {list.data && list.data.items.length === 0 && (
              <Empty title={status === "Pending" ? "No requests waiting" : "No requests here"}>
                <p>{status === "Pending" ? "When a renter asks for one of your homes, it appears here and we let you know." : "Try another tab or another property."}</p>
              </Empty>
            )}
            {list.data && list.data.items.length > 0 && (
              <div className="ownerreq">
                {list.data.items.map((item) => (
                  <article key={item.id} className="ownerreq__row">
                    <div>
                      <h3 className="ownerreq__home"><Link to={`/owner/properties/${item.property.id}`}>{item.property.name}, {item.unit.unitNumber}</Link></h3>
                      <div className="ownerreq__sub">{item.property.code} · {item.unit.code}</div>
                      <div className="ownerreq__who" style={{ marginTop: 8 }}>
                        <b>{item.requester.fullName}</b>
                        {item.requester.verified && <span className="tag tag--ok">Verified</span>}
                        <span className="muted small">Member since {memberSince(item.requester.memberSince)}</span>
                      </div>
                    </div>
                    <div className="ownerreq__side">
                      <StatusTag value={item.status} />
                      <span className="ownerreq__rent">{formatMoney(item.unit.monthlyRent, currency)}</span>
                      <span className="muted small">Asked {formatDate(item.createdAt)}</span>
                    </div>
                    {item.message && <blockquote className="ownerreq__msg">“{item.message}”</blockquote>}
                  </article>
                ))}
              </div>
            )}
            {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} total={list.data.total} onPage={setPage} />}
          </div>
        </WithAside>
      </div>
    </div>
  );
}
