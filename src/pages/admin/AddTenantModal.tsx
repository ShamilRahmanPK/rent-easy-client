import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { useToast } from "../../components/Toast";
import { Alert, Field, Modal } from "../../components/ui";
import { ID_TYPES, formatMoney } from "../../lib/format";
import { useCurrency } from "../../lib/currency";
import { useDebounced } from "../../lib/hooks";
import type { Page, Property, User } from "../../lib/types";

// An admin creates the tenant's account. Optionally uploads the ID and puts the tenant straight into a vacant home.
export default function AddTenantModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const currency = useCurrency();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({ fullName: "", email: "", phone: "", idType: "philsys", idNumber: "" });
  const [document, setDocument] = useState<File | null>(null);
  const [propertySearch, setPropertySearch] = useState("");
  const [propertyId, setPropertyId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState("");
  const search = useDebounced(propertySearch);

  const propertyList = useQuery({ queryKey: ["properties", "pick", search], queryFn: () => api.get<Page<Property>>("/properties", { q: search, approval: "Approved", pageSize: 6 }), enabled: search.length >= 2 && !propertyId });
  const detail = useQuery({ queryKey: ["property", propertyId], queryFn: () => api.get<Property>(`/properties/${propertyId}`), enabled: !!propertyId });
  const vacant = detail.data?.units?.filter((unit) => unit.status === "Vacant") ?? [];

  const assigning = Boolean(unitId);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });

  const create = useMutation({
    mutationFn: async () => {
      const person = await api.post<User>("/users/tenants", {
        fullName: form.fullName,
        email: form.email,
        phone: form.phone.trim() || null,
        idType: form.idNumber.trim() ? form.idType : null,
        idNumber: form.idNumber.trim() || null,
      });
      // The account exists from here on, so a later problem is reported without losing it.
      try {
        if (document) {
          const body = new FormData();
          body.append("document", document);
          await api.post(`/users/${person.id}/id-document`, body);
        }
        if (unitId) await api.post("/tenancies", { unitId, tenantId: person.id, startDate });
      } catch (caught) {
        return { person, problem: errorMessage(caught) };
      }
      return { person, problem: "" };
    },
    onSuccess: ({ person, problem }) => {
      queryClient.invalidateQueries({ queryKey: ["people"] });
      queryClient.invalidateQueries({ queryKey: ["tenancies"] });
      queryClient.invalidateQueries({ queryKey: ["admin"] });
      if (problem) toast.error(`Account created, but the next step failed: ${problem}`);
      else toast.success(unitId ? "Tenant created and linked to the home. They received an email to set their password." : "Tenant created. They received an email to set their password.");
      onClose();
      navigate(`/admin/people/${person.id}`);
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (assigning && (!form.idNumber.trim() || !document)) {
      setError("To put the tenant in a home, add their ID number and a copy of the ID.");
      return;
    }
    create.mutate();
  };

  return (
    <Modal title="Add a tenant" onClose={onClose} wide>
      <form className="stack" onSubmit={submit}>
        {error && <Alert>{error}</Alert>}
        <div className="grid-2">
          <Field label="Full name">{(id) => <input id={id} className="input" required value={form.fullName} onChange={set("fullName")} />}</Field>
          <Field label="Email" hint="They get a link here to set their own password.">{(id) => <input id={id} className="input" type="email" required value={form.email} onChange={set("email")} />}</Field>
          <Field label="Mobile number (optional)">{(id) => <input id={id} className="input" type="tel" placeholder="+63 917 123 4567" value={form.phone} onChange={set("phone")} />}</Field>
          <span />
          <Field label="ID type">
            {(id) => <select id={id} className="select" value={form.idType} onChange={set("idType")}>{ID_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>}
          </Field>
          <Field label="ID number">{(id) => <input id={id} className="input" value={form.idNumber} onChange={set("idNumber")} />}</Field>
        </div>
        <Field label="Copy of the ID (optional)" hint="PDF, JPG or PNG up to 10 MB. Kept private. Needed before the tenant can be put in a home.">
          {(id) => <input id={id} className="input" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setDocument(event.target.files?.[0] ?? null)} />}
        </Field>

        <div className="stack stack--sm">
          <span className="label">Put them in a home now (optional)</span>
          {propertyId && detail.data ? (
            <div className="row row--between panel" style={{ padding: 12 }}>
              <span>{detail.data.name} · {detail.data.code}</span>
              <button type="button" className="link small" onClick={() => { setPropertyId(""); setUnitId(""); }}>Change</button>
            </div>
          ) : (
            <>
              <input className="input" aria-label="Search properties" placeholder="Search approved properties by name or city…" value={propertySearch} onChange={(event) => setPropertySearch(event.target.value)} />
              {propertyList.data?.items.map((item) => (
                <button key={item.id} type="button" className="menu__item" style={{ border: "1px solid var(--line)" }} onClick={() => setPropertyId(item.id)}>
                  <b>{item.name}</b><span className="muted small">{item.address.city} · {item.totalUnits} units</span>
                </button>
              ))}
              {propertyList.data?.items.length === 0 && <p className="muted small">No approved property found.</p>}
            </>
          )}
        </div>
        {propertyId && (
          <div className="grid-2">
            <Field label="Vacant home">
              {(id) => (
                <select id={id} className="select" value={unitId} onChange={(event) => setUnitId(event.target.value)}>
                  <option value="">{detail.isLoading ? "Loading…" : vacant.length ? "Select a home…" : "No vacant homes"}</option>
                  {vacant.map((unit) => <option key={unit.id} value={unit.id}>{unit.unitNumber} · {formatMoney(unit.monthlyRent, currency)}</option>)}
                </select>
              )}
            </Field>
            <Field label="Starts on">{(id) => <input id={id} className="input" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />}</Field>
          </div>
        )}

        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" disabled={create.isPending}>{create.isPending ? "Creating…" : assigning ? "Create and link" : "Create tenant"}</button>
        </div>
      </form>
    </Modal>
  );
}
