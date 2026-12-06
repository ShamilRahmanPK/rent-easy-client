import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { useToast } from "../../components/Toast";
import { AsideCard, AsideLinks, AsideRows, AsideTodo, WithAside, useCount } from "../../components/SidePanel";
import { Alert, Empty, Field, Modal, PageHeader, Pagination, Spinner, StatusTag } from "../../components/ui";
import { ROLE_LABEL, formatDate } from "../../lib/format";
import { useDebounced, usePageTitle } from "../../lib/hooks";
import type { Page, Role, User } from "../../lib/types";
import { errorMessage } from "../../api/client";
import AddTenantModal from "./AddTenantModal";

function StaffModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ fullName: "", email: "", role: "admin" });
  const [error, setError] = useState("");
  const create = useMutation({
    mutationFn: () => api.post("/users/staff", form),
    onSuccess: () => {
      toast.success("Account created. They received an email to set their password.");
      queryClient.invalidateQueries({ queryKey: ["people"] });
      onClose();
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  return (
    <Modal title="Add an admin" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); create.mutate(); }}>
        {error && <Alert>{error}</Alert>}
        <Field label="Full name">{(id) => <input id={id} className="input" required value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />}</Field>
        <Field label="Email">{(id) => <input id={id} className="input" type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />}</Field>
        <Field label="Role" hint="An accountant keeps the books: bills, payments, refunds and matching to statements. Super admins can also manage staff, settings and email wording.">
          {(id) => (
            <select id={id} className="select" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
              <option value="admin">Admin</option>
              <option value="accountant">Accountant</option>
              <option value="super_admin">Super admin</option>
            </select>
          )}
        </Field>
        <p className="muted small">They get an email with a link, valid for 72 hours, to choose their own password.</p>
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" disabled={create.isPending}>{create.isPending ? "Creating…" : "Create account"}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function People() {
  usePageTitle("People");
  const { isSuperAdmin } = useAuth();
  const [search, setSearch] = useState("");
  const q = useDebounced(search);
  const [params] = useSearchParams();
  const [role, setRole] = useState(params.get("role") ?? "");
  useEffect(() => { setRole(params.get("role") ?? ""); setPage(1); }, [params]);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [addingTenant, setAddingTenant] = useState(false);

  const list = useQuery({
    queryKey: ["people", { q, role, status, page }],
    queryFn: () => api.get<Page<User>>("/users", { q, role, status, page, pageSize: 20 }),
    placeholderData: (previous) => previous,
  });

  const everyone = useCount("people", "/users", {});
  const owners = useCount("people", "/users", { role: "owner" });
  const tenants = useCount("people", "/users", { role: "tenant" });
  const admins = useCount("people", "/users", { role: "admin" });
  const accountants = useCount("people", "/users", { role: "accountant" });
  const superAdmins = useCount("people", "/users", { role: "super_admin" });
  const suspended = useCount("people", "/users", { status: "Suspended" });
  const pick = (nextRole: string, nextStatus: string) => { setRole(nextRole); setStatus(nextStatus); setPage(1); };

  const aside = (
    <>
      <AsideCard eyebrow="At a glance" title="People">
        <AsideRows rows={[
          { label: "Everyone", value: everyone, active: !role && !status, onClick: () => pick("", "") },
          { label: "Owners", value: owners, active: role === "owner" && !status, onClick: () => pick("owner", "") },
          { label: "Tenants", value: tenants, active: role === "tenant" && !status, onClick: () => pick("tenant", "") },
          { label: "Admins", value: admins, active: role === "admin" && !status, onClick: () => pick("admin", "") },
          { label: "Accountants", value: accountants, active: role === "accountant" && !status, onClick: () => pick("accountant", "") },
          { label: "Super admins", value: superAdmins, active: role === "super_admin" && !status, onClick: () => pick("super_admin", "") },
          { label: "Suspended", value: suspended, tone: suspended ? "bad" : undefined, active: status === "Suspended", onClick: () => pick("", "Suspended") },
        ]} />
      </AsideCard>
      <AsideCard title="Good to know">
        <AsideTodo check items={[
          { text: "Owner and tenant are automatic", hint: "They follow from what a person owns and rents, so nobody sets them by hand." },
          { text: "Check the ID before linking a tenant", hint: "Open the person to see their ID details and copy." },
          { text: "Suspend instead of deleting", hint: "Their history stays, and they are signed out at once." },
        ]} />
        <AsideLinks links={[{ to: "/admin/tenancies", label: "Tenancies" }, { to: "/admin/rent-requests", label: "Rent requests" }, { to: "/admin/audit", label: "Audit log" }]} />
      </AsideCard>
    </>
  );

  return (
    <div className="container page">
      <PageHeader eyebrow="Admin" title="People" subtitle="Everyone with an account." actions={<span className="row">{isSuperAdmin && <button type="button" className="btn btn--ghost" onClick={() => setAdding(true)}>Add an admin</button>}<button type="button" className="btn" onClick={() => setAddingTenant(true)}>Add a tenant</button></span>} />
      <WithAside aside={aside}>
      <div className="stack">
        <div className="row">
          <div className="field grow" style={{ minWidth: 220 }}>
            <label htmlFor="u-search" className="sr-only">Search</label>
            <input id="u-search" className="input" placeholder="Search by name, email or account ID" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          </div>
          <select className="select" aria-label="Role" style={{ width: 170 }} value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }}>
            <option value="">All roles</option>
            {(Object.keys(ROLE_LABEL) as Role[]).map((key) => <option key={key} value={key}>{ROLE_LABEL[key]}</option>)}
          </select>
          <select className="select" aria-label="Status" style={{ width: 170 }} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">Any status</option>
            <option value="Active">Active</option>
            <option value="Suspended">Suspended</option>
            <option value="Deactivated">Deactivated</option>
          </select>
        </div>
        {list.isLoading && <Spinner />}
        {list.data && list.data.items.length === 0 && <Empty title="No one matches" />}
        {list.data && list.data.items.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>ID</th><th>Name</th><th>Roles</th><th>Status</th><th>Joined</th><th></th></tr></thead>
              <tbody>
                {list.data.items.map((person) => (
                  <tr key={person.id}>
                    <td className="mono">{person.userId}</td>
                    <td><Link to={`/admin/people/${person.id}`} className="title" style={{ textDecoration: "none" }}>{person.fullName}</Link><br /><span className="muted small">{person.email}{!person.emailVerified && " · not verified"}</span></td>
                    <td><span className="row" style={{ gap: 4 }}>{person.roles.map((item) => <span key={item} className={`tag${item === "user" ? "" : " tag--brand"}`}>{ROLE_LABEL[item]}</span>)}</span></td>
                    <td><StatusTag value={person.status} /></td>
                    <td className="nowrap">{formatDate(person.createdAt)}</td>
                    <td className="right"><Link className="link small" to={`/admin/people/${person.id}`}>Open</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} total={list.data.total} onPage={setPage} />}
      </div>
      </WithAside>
      {adding && <StaffModal onClose={() => setAdding(false)} />}
      {addingTenant && <AddTenantModal onClose={() => setAddingTenant(false)} />}
    </div>
  );
}
