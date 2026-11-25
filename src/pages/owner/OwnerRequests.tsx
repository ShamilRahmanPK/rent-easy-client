import { useSearchParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { AsideCard, AsideSteps, WithAside } from "../../components/SidePanel";
import { Alert, Empty, PageHeader, Spinner, Tabs } from "../../components/ui";
import { formatDate, formatMoney } from "../../lib/format";
import { useCurrency } from "../../lib/currency";
import { usePageTitle } from "../../lib/hooks";
import type { Page, Property } from "../../lib/types";
import "../../styles/owner-case.css";
import "../../styles/saved.css";

// What GET /owner/requests returns now: offers RentEasy has passed on to this owner.
interface Offer {
  id: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled";
  stage: string;
  decision: "accepted" | "declined" | null;
  awaitingYou: boolean;
  offeredAt: string | null;
  moveInDate: string | null;
  createdAt: string;
  unit: { id: string; code: string; unitNumber: string; monthlyRent: number };
  property: { id: string; code: string; name: string };
  requester: { fullName: string; memberSince: string; verified: boolean };
}

const TABS = [
  { id: "waiting", label: "Waiting for your answer" },
  { id: "accepted", label: "Accepted" },
  { id: "declined", label: "Declined" },
  { id: "all", label: "All" },
];

const memberSince = (value: string) => new Date(value).toLocaleDateString("en-GB", { month: "short", year: "numeric" });

function outcome(item: Offer): { label: string; tone: string } {
  if (item.awaitingYou) return { label: "Waiting for your answer", tone: "tag--warn" };
  if (item.status === "Approved") return { label: "Rented", tone: "tag--ok" };
  if (item.status !== "Pending") return { label: "Closed", tone: "" };
  if (item.decision === "accepted") return { label: "You accepted. Lease being prepared", tone: "tag--ok" };
  if (item.decision === "declined") return { label: "You declined", tone: "" };
  return { label: "In progress", tone: "tag--brand" };
}

const matches = (tab: string, item: Offer) =>
  tab === "all" || (tab === "waiting" && item.awaitingYou) || (tab === "accepted" && item.decision === "accepted") || (tab === "declined" && item.decision === "declined");

export default function OwnerRequests() {
  usePageTitle("Offers from RentEasy");
  const currency = useCurrency();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") ?? "waiting";
  const propertyId = params.get("propertyId") ?? "";

  const change = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };

  const properties = useQuery({ queryKey: ["properties", "mine", "all"], queryFn: () => api.get<Page<Property>>("/properties", { page: 1, pageSize: 100 }), staleTime: 20_000 });
  const list = useQuery({
    queryKey: ["owner", "requests", { propertyId }],
    queryFn: () => api.get<Page<Offer>>("/owner/requests", { propertyId: propertyId || undefined, page: 1, pageSize: 100 }),
    placeholderData: (previous) => previous,
  });

  const items = (list.data?.items ?? []).filter((item) => matches(tab, item));
  const waitingCount = (list.data?.items ?? []).filter((item) => item.awaitingYou).length;

  return (
    <div className="container page">
      <PageHeader eyebrow="For owners" title="Offers from RentEasy" subtitle="Renters RentEasy has checked and wants to introduce to you." />
      <Alert kind="ok">RentEasy talks to renters and checks them first. You only hear from us when a renter is ready. Your answers go to RentEasy, never to the renter.</Alert>
      <div style={{ marginTop: 18 }}>
        <WithAside
          aside={
            <>
              <AsideCard eyebrow="What happens next" title="How an offer works">
                <AsideSteps steps={[
                  { title: "A renter asks RentEasy", text: "We talk to them, check their ID and confirm they really want your home." },
                  { title: "We bring you the offer", text: "You see a short name, the move-in date, the rent and the lease length." },
                  { title: "You answer", text: "Accept or decline. If you accept, we prepare the lease and you both sign online." },
                ]} />
              </AsideCard>
              <AsideCard title="Good to know">
                <p className="aside__text">A “Verified” tag means the renter confirmed their email and added an ID. Contact details are never shown, and you never need to speak to the renter.</p>
                <Link className="link small" to="/owner/properties">Back to My properties</Link>
              </AsideCard>
            </>
          }
        >
          <div className="stack">
            <div className="row row--between" style={{ alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
              <Tabs tabs={TABS.map((item) => (item.id === "waiting" && waitingCount ? { ...item, label: `${item.label} (${waitingCount})` } : item))} value={tab} onChange={(id) => change({ tab: id === "waiting" ? undefined : id })} />
              <div className="field" style={{ minWidth: 220 }}>
                <label htmlFor="req-property">Property</label>
                <select id="req-property" className="select" value={propertyId} onChange={(event) => change({ propertyId: event.target.value || undefined })}>
                  <option value="">All my properties</option>
                  {properties.data?.items.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
                </select>
              </div>
            </div>

            {list.isLoading && <Spinner />}
            {list.isError && <Alert>We could not load your offers. Please try again in a moment.</Alert>}
            {list.data && items.length === 0 && (
              <Empty title={tab === "waiting" ? "Nothing waiting for you" : "No offers here"}>
                <p>{(list.data.items.length === 0) ? "No offers yet. When a verified renter is ready for one of your homes, RentEasy will bring them to you here." : "Try another tab or another property."}</p>
              </Empty>
            )}
            {items.length > 0 && (
              <div className="ownerreq">
                {items.map((item) => {
                  const state = outcome(item);
                  return (
                    <article key={item.id} className="ownerreq__row">
                      <div>
                        <h3 className="ownerreq__home"><Link to={`/cases/${item.id}`}>{item.property.name}, {item.unit.unitNumber}</Link></h3>
                        <div className="ownerreq__sub">{item.property.code} · {item.unit.code}</div>
                        <div className="ownerreq__who" style={{ marginTop: 8 }}>
                          <b>{item.requester.fullName}</b>
                          {item.requester.verified && <span className="tag tag--ok">Verified</span>}
                          <span className="muted small">Member since {memberSince(item.requester.memberSince)}</span>
                        </div>
                        {item.moveInDate && <div className="muted small" style={{ marginTop: 6 }}>Wants to move in on {formatDate(item.moveInDate)}</div>}
                      </div>
                      <div className="ownerreq__side">
                        <span className={`tag ${state.tone}`.trim()}>{state.label}</span>
                        <span className="ownerreq__rent">{formatMoney(item.unit.monthlyRent, currency)}</span>
                        <span className="muted small">Offered {formatDate(item.offeredAt ?? item.createdAt)}</span>
                        <Link className={item.awaitingYou ? "btn btn--sm ownerreq__cta" : "link small ownerreq__cta"} to={`/cases/${item.id}`}>{item.awaitingYou ? "Answer" : "Open"}</Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </WithAside>
      </div>
    </div>
  );
}
