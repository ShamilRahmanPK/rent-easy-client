import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { SaveHomeButton } from "../components/SaveHomeButton";
import { useToast } from "../components/Toast";
import { Alert, ConfirmModal, Empty, PageHeader, Pagination, Photo, Spinner, Tabs } from "../components/ui";
import { formatMoney, unitTypeLabel } from "../lib/format";
import { usePageTitle } from "../lib/hooks";
import type { SavedHome, SavedHomesPage, SavedSearch } from "../lib/savedTypes";
import "../styles/saved.css";

const factsOf = (home: SavedHome) =>
  home.unitType === "commercial" || home.unitType === "bedspace"
    ? `${unitTypeLabel(home.unitType, home.commercialUse)} · ${home.floorArea} m²`
    : home.unitType === "room"
      ? `Room · ${home.bathrooms} ba · ${home.floorArea} m²`
      : `${home.bedrooms === 0 ? "Studio" : `${home.bedrooms} bd`} · ${home.bathrooms} ba · ${home.floorArea} m²`;

function SavedHomeCard({ home, currency }: { home: SavedHome; currency: string }) {
  const title = `${home.property.name}, ${home.unitNumber}`;
  return (
    <article className={`savedcard${home.available ? "" : " savedcard--gone"}`}>
      <div className="savedcard__photo">
        <Photo file={home.coverPhoto} alt={title} thumb />
        {/* The heart on a saved home removes it, so a rented home can be cleared away too. */}
        <SaveHomeButton unitId={home.id} />
        {!home.available && <span className="savedcard__gone">No longer available</span>}
      </div>
      <div className="savedcard__body">
        <h3 className="savedcard__title">{home.available ? <Link to={`/residences/${home.id}`}>{title}</Link> : title}</h3>
        <div className="muted small">{home.property.city}, {home.property.province}</div>
        <div className="muted small">{factsOf(home)}</div>
        {!home.available && <p className="savedcard__note">This home was rented or taken off the site.</p>}
        <div className="savedcard__price">
          <span><b>{formatMoney(home.monthlyRent, currency)}</b> / month</span>
          {home.available && <Link className="link small" to={`/residences/${home.id}`}>Details →</Link>}
        </div>
      </div>
    </article>
  );
}

function SavedHomes() {
  const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ["saved", "homes", page], queryFn: () => api.get<SavedHomesPage>("/saved/homes", { page, pageSize: 12 }), placeholderData: (previous) => previous });
  const gone = list.data?.items.filter((home) => !home.available).length ?? 0;

  return (
    <section className="stack" style={{ marginTop: 20 }}>
      {list.isLoading && <Spinner />}
      {list.isError && <Alert>We could not load your saved homes.</Alert>}
      {list.data && list.data.items.length === 0 && (
        <Empty title="No saved homes yet">
          <p>Tap the heart on a home to keep it here. We tell you if its rent goes down.</p>
          <p style={{ marginTop: 14 }}><Link className="btn" to="/homes">Find a home</Link></p>
        </Empty>
      )}
      {gone > 0 && <Alert kind="warn">{gone === 1 ? "One of these homes is" : `${gone} of these homes are`} no longer available. Tap the heart to clear {gone === 1 ? "it" : "them"} away.</Alert>}
      {list.data && list.data.items.length > 0 && (
        <div className="cards">{list.data.items.map((home) => <SavedHomeCard key={home.id} home={home} currency={list.data.currency} />)}</div>
      )}
      {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} total={list.data.total} onPage={setPage} />}
    </section>
  );
}

function SearchRow({ search }: { search: SavedSearch }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(search.name);
  const [confirming, setConfirming] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["saved", "searches"] });

  const update = useMutation({
    mutationFn: (changes: { name?: string; alerts?: boolean }) => api.patch<SavedSearch>(`/saved/searches/${search.id}`, changes),
    onSuccess: (_data, changes) => {
      refresh();
      if (changes.name !== undefined) setRenaming(false);
      if (changes.alerts !== undefined) toast.success(changes.alerts ? "Alerts are on. We will email you about new homes." : "Alerts are off.");
    },
    onError: toast.error,
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/saved/searches/${search.id}`),
    onSuccess: () => { setConfirming(false); refresh(); toast.success("Search removed."); },
    onError: toast.error,
  });

  return (
    <div className="searchrow">
      <div>
        {renaming ? (
          <form className="searchrow__rename" onSubmit={(event) => { event.preventDefault(); if (name.trim()) update.mutate({ name: name.trim() }); }}>
            <label htmlFor={`rename-${search.id}`} className="sr-only">Name</label>
            <input id={`rename-${search.id}`} className="input" value={name} maxLength={120} autoFocus onChange={(event) => setName(event.target.value)} />
            <button type="submit" className="btn btn--sm" disabled={update.isPending || !name.trim()}>Save</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setRenaming(false); setName(search.name); }}>Cancel</button>
          </form>
        ) : (
          <h3 className="searchrow__name">{search.name}</h3>
        )}
        <div className="searchrow__meta">
          {search.matches > 0 ? <><b>{search.matches} home{search.matches === 1 ? "" : "s"}</b> match{search.matches === 1 ? "es" : ""} now</> : "No homes match right now"}
        </div>
      </div>
      <div className="searchrow__actions">
        <label className="switch">
          <input type="checkbox" role="switch" checked={search.alerts} disabled={update.isPending} onChange={(event) => update.mutate({ alerts: event.target.checked })} />
          <span className="switch__track" aria-hidden="true" />
          <span>Email alerts</span>
        </label>
        <Link className="btn btn--sm" to={`/homes?${search.query}`}>See the homes</Link>
        {!renaming && <button type="button" className="link small" onClick={() => setRenaming(true)}>Rename</button>}
        <button type="button" className="link small" style={{ color: "var(--danger)" }} onClick={() => setConfirming(true)}>Delete</button>
      </div>
      {confirming && (
        <ConfirmModal
          title="Delete this saved search?"
          message={<>“{search.name}” and its email alerts will be removed. The homes themselves are not affected.</>}
          confirmLabel="Delete"
          danger
          busy={remove.isPending}
          onConfirm={() => remove.mutate()}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  );
}

function SavedSearches() {
  const list = useQuery({ queryKey: ["saved", "searches"], queryFn: () => api.get<SavedSearch[]>("/saved/searches") });
  return (
    <section className="stack" style={{ marginTop: 20 }}>
      {list.isLoading && <Spinner />}
      {list.isError && <Alert>{errorMessage(list.error)}</Alert>}
      {list.data && list.data.length === 0 && (
        <Empty title="No saved searches yet">
          <p>On the Homes page, choose a city, a rent or a kind of place, then press “Save this search”. We email you when a new home matches.</p>
          <p style={{ marginTop: 14 }}><Link className="btn" to="/homes">Go to Homes</Link></p>
        </Empty>
      )}
      {list.data && list.data.length > 0 && (
        <>
          <p className="muted">We check your saved searches regularly and email you when a new home matches. Turn alerts off for any search below.</p>
          <div>{list.data.map((search) => <SearchRow key={search.id} search={search} />)}</div>
        </>
      )}
    </section>
  );
}

export default function SavedPage() {
  usePageTitle("Saved");
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "searches" ? "searches" : "homes";

  return (
    <div className="container page">
      <PageHeader eyebrow="Your list" title="Saved" subtitle="Homes you want to come back to, and searches that tell you when something new appears." />
      <Tabs
        tabs={[{ id: "homes", label: "Saved homes" }, { id: "searches", label: "Saved searches" }]}
        value={tab}
        onChange={(id) => setParams(id === "homes" ? {} : { tab: id }, { replace: true })}
      />
      {tab === "homes" ? <SavedHomes /> : <SavedSearches />}
    </div>
  );
}
