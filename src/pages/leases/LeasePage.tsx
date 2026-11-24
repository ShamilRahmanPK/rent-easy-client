import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { useToast } from "../../components/Toast";
import { Alert, ConfirmModal, Empty, Field, Modal, PageHeader, Spinner, StatusTag } from "../../components/ui";
import { UTILITIES, formatDate, formatDateTime, formatMoney, labelOf } from "../../lib/format";
import { useCurrency } from "../../lib/currency";
import { usePageTitle } from "../../lib/hooks";
import { LEASE_STATUS_LABEL, LEASE_STEPS, LEASE_TAG_TONE, leaseStepIndex, ordinal, type Lease } from "../../lib/leaseTypes";
import "../../styles/lease.css";

const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="lease-clause__row"><span>{label}</span><span>{children}</span></div>;
const Clause = ({ title, children }: { title: string; children: ReactNode }) => <section className="lease-clause"><h4>{title}</h4>{children}</section>;

interface Form {
  monthlyRent: string; securityDeposit: string; advanceMonths: string; startDate: string; endDate: string; dueDay: string; noticePeriodMonths: string;
  utilities: string; petsAllowed: boolean; smokingAllowed: boolean; houseRules: string; additionalTerms: string;
}
const toForm = (lease: Lease): Form => ({
  monthlyRent: String(lease.monthlyRent), securityDeposit: lease.securityDeposit === null ? "" : String(lease.securityDeposit), advanceMonths: String(lease.advanceMonths),
  startDate: lease.startDate ?? "", endDate: lease.endDate ?? "", dueDay: String(lease.dueDay), noticePeriodMonths: String(lease.noticePeriodMonths),
  utilities: lease.utilities, petsAllowed: lease.petsAllowed, smokingAllowed: lease.smokingAllowed, houseRules: lease.houseRules ?? "", additionalTerms: lease.additionalTerms ?? "",
});

// Only what changed is sent, so an untouched lease is never rewritten.
function changesFrom(lease: Lease, form: Form) {
  const before = toForm(lease);
  const out: Record<string, unknown> = {};
  if (form.monthlyRent !== before.monthlyRent) out.monthlyRent = Number(form.monthlyRent);
  if (form.securityDeposit !== before.securityDeposit) out.securityDeposit = form.securityDeposit.trim() === "" ? null : Number(form.securityDeposit);
  if (form.advanceMonths !== before.advanceMonths) out.advanceMonths = Number(form.advanceMonths);
  if (form.startDate !== before.startDate) out.startDate = form.startDate;
  if (form.endDate !== before.endDate) out.endDate = form.endDate === "" ? null : form.endDate;
  if (form.dueDay !== before.dueDay) out.dueDay = Number(form.dueDay);
  if (form.noticePeriodMonths !== before.noticePeriodMonths) out.noticePeriodMonths = Number(form.noticePeriodMonths);
  if (form.utilities !== before.utilities) out.utilities = form.utilities;
  if (form.petsAllowed !== before.petsAllowed) out.petsAllowed = form.petsAllowed;
  if (form.smokingAllowed !== before.smokingAllowed) out.smokingAllowed = form.smokingAllowed;
  if (form.houseRules !== before.houseRules) out.houseRules = form.houseRules.trim() === "" ? null : form.houseRules.trim();
  if (form.additionalTerms !== before.additionalTerms) out.additionalTerms = form.additionalTerms.trim() === "" ? null : form.additionalTerms.trim();
  return out;
}

function EditForm({ lease, onDone }: { lease: Lease; onDone: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Form>(toForm(lease));
  const [error, setError] = useState("");
  const set = (key: keyof Form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  const save = useMutation({
    mutationFn: () => api.patch<Lease>(`/leases/${lease.id}`, changesFrom(lease, form)),
    onSuccess: (updated) => {
      queryClient.setQueryData(["lease", lease.id], updated);
      queryClient.invalidateQueries({ queryKey: ["leases"] });
      toast.success("Lease saved");
      onDone();
    },
    onError: (caught) => setError(errorMessage(caught)),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (Object.keys(changesFrom(lease, form)).length === 0) return onDone();
    save.mutate();
  };
  return (
    <form className="stack" onSubmit={submit}>
      {error && <Alert>{error}</Alert>}
      <div className="grid-2">
        <Field label="Monthly rent (PHP)">{(id) => <input id={id} className="input" type="number" min="1" step="0.01" required value={form.monthlyRent} onChange={set("monthlyRent")} />}</Field>
        <Field label="Security deposit (PHP)" hint="Leave empty if there is none.">{(id) => <input id={id} className="input" type="number" min="0" step="0.01" value={form.securityDeposit} onChange={set("securityDeposit")} />}</Field>
        <Field label="Advance rent (months)">{(id) => <input id={id} className="input" type="number" min="0" max="12" required value={form.advanceMonths} onChange={set("advanceMonths")} />}</Field>
        <Field label="Rent is due on day" hint="1 to 28 of every month.">{(id) => <input id={id} className="input" type="number" min="1" max="28" required value={form.dueDay} onChange={set("dueDay")} />}</Field>
        <Field label="Starts on">{(id) => <input id={id} className="input" type="date" required value={form.startDate} onChange={set("startDate")} />}</Field>
        <Field label="Ends on" hint="Leave empty for month to month.">{(id) => <input id={id} className="input" type="date" value={form.endDate} onChange={set("endDate")} />}</Field>
        <Field label="Notice to end (months)">{(id) => <input id={id} className="input" type="number" min="0" max="12" required value={form.noticePeriodMonths} onChange={set("noticePeriodMonths")} />}</Field>
        <Field label="Utilities">
          {(id) => <select id={id} className="select" value={form.utilities} onChange={set("utilities")}>{UTILITIES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>}
        </Field>
      </div>
      <div className="row">
        <label className="check"><input type="checkbox" checked={form.petsAllowed} onChange={(event) => setForm({ ...form, petsAllowed: event.target.checked })} /> Pets allowed</label>
        <label className="check"><input type="checkbox" checked={form.smokingAllowed} onChange={(event) => setForm({ ...form, smokingAllowed: event.target.checked })} /> Smoking allowed</label>
      </div>
      <Field label="House rules (optional)">{(id) => <textarea id={id} className="textarea" maxLength={3000} value={form.houseRules} onChange={set("houseRules")} />}</Field>
      <Field label="Additional terms (optional)" hint="Anything else you both agree, for example which utilities are included.">{(id) => <textarea id={id} className="textarea" maxLength={5000} value={form.additionalTerms} onChange={set("additionalTerms")} />}</Field>
      <div className="row row--end">
        <button type="button" className="btn btn--ghost" onClick={onDone}>Cancel</button>
        <button type="submit" className="btn" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save lease"}</button>
      </div>
    </form>
  );
}

// What the viewer should do now, in one plain sentence.
function intro(lease: Lease): { kind: "ok" | "warn"; text: string } {
  const owner = lease.yourSide === "owner", tenant = lease.yourSide === "tenant";
  const first = lease.tenantName.split(" ")[0];
  if (lease.status === "Cancelled") return { kind: "warn", text: "This lease was cancelled before it was signed." };
  if (lease.status === "Signed") return { kind: "ok", text: `Both sides signed on ${formatDateTime(lease.landlordSignedAt && lease.tenantSignedAt ? (lease.landlordSignedAt > lease.tenantSignedAt ? lease.landlordSignedAt : lease.tenantSignedAt) : lease.sentAt)}. Download the signed copy and keep it.` };
  if (lease.status === "Draft") return { kind: "warn", text: owner ? `You are the owner. Check the details, then send it to ${first} to sign.` : "This is a draft. Check the details, then send it to the tenant to sign." };
  const youSigned = owner ? lease.landlordSignedAt : tenant ? lease.tenantSignedAt : null;
  if (youSigned) return { kind: "ok", text: "You signed. We are waiting for the other side." };
  if (tenant) return { kind: "warn", text: "Read the lease and sign it if you agree." };
  if (owner) return { kind: "warn", text: `Read the lease and sign it if you agree. ${first} can sign too.` };
  return { kind: "warn", text: "Waiting for the owner and the tenant to sign." };
}

export default function LeasePage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const currency = useCurrency();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<"send" | "withdraw" | "cancel" | null>(null);
  const [signing, setSigning] = useState(false);
  const [typedName, setTypedName] = useState("");
  const [agree, setAgree] = useState(false);
  const [signError, setSignError] = useState("");

  const query = useQuery({ queryKey: ["lease", id], queryFn: () => api.get<Lease>(`/leases/${id}`), retry: false });
  usePageTitle("Lease agreement");

  const refresh = (lease: Lease) => {
    queryClient.setQueryData(["lease", id], lease);
    queryClient.invalidateQueries({ queryKey: ["lease"] });
    queryClient.invalidateQueries({ queryKey: ["leases"] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };
  const act = useMutation({
    mutationFn: (what: "send" | "withdraw" | "cancel") => api.post<Lease>(`/leases/${id}/${what}`, {}),
    onSuccess: (lease, what) => {
      setConfirm(null);
      refresh(lease);
      toast.success(what === "send" ? "Sent. The tenant has been told." : what === "withdraw" ? "Taken back. You can edit it again." : "Lease cancelled");
    },
    onError: (caught) => { setConfirm(null); toast.error(caught); },
  });
  const sign = useMutation({
    mutationFn: () => api.post<Lease>(`/leases/${id}/sign`, { fullName: typedName.trim(), agree: true }),
    onSuccess: (lease) => {
      setSigning(false);
      setTypedName("");
      setAgree(false);
      refresh(lease);
      toast.success(lease.status === "Signed" ? "Signed. The lease is complete." : "Signed. We are waiting for the other side.");
    },
    onError: (caught) => setSignError(errorMessage(caught)),
  });

  if (query.isLoading) return <Spinner />;
  if (query.isError || !query.data) {
    return <div className="container page"><Empty title="This lease agreement is not available"><p>It may not have been sent yet, or it may belong to someone else.</p><p style={{ marginTop: 14 }}><Link className="btn" to="/">Go to the homepage</Link></p></Empty></div>;
  }
  const lease = query.data;
  const can = (action: string) => lease.actions.includes(action);
  const note = intro(lease);
  const step = leaseStepIndex(lease.status);
  const expectedName = lease.yourSide === "owner" ? lease.landlordName : lease.tenantName;
  const back = lease.yourSide === "tenant" ? "/my-rentals" : user && lease.yourSide === "staff" ? "/admin/tenancies" : "/owner/tenants";

  return (
    <div className="container page">
      <p className="small" style={{ marginBottom: 12 }}><Link className="link" to={back}>← Back</Link></p>
      <PageHeader
        eyebrow="Lease agreement"
        title={`${lease.property.name}, unit ${lease.unit.unitNumber}`}
        subtitle={`${lease.landlordName} and ${lease.tenantName}`}
        actions={<StatusTag value={LEASE_TAG_TONE[lease.status]} label={LEASE_STATUS_LABEL[lease.status]} />}
      />
      <div className="stack">
        {step >= 0 && (
          <div className="lease-steps" aria-label="Progress">
            {LEASE_STEPS.map((item, index) => (
              <div key={item.id} className="lease-steps__item" data-state={index < step || lease.status === "Signed" ? "done" : index === step ? "now" : "todo"}>
                <span className="lease-steps__dot">{index < step || lease.status === "Signed" ? "✓" : index + 1}</span>{item.label}
              </div>
            ))}
          </div>
        )}
        <Alert kind={note.kind}>{note.text}</Alert>

        <div className="row">
          {can("edit") && !editing && <button type="button" className="btn btn--ghost" onClick={() => setEditing(true)}>Edit details</button>}
          {can("send") && !editing && <button type="button" className="btn" onClick={() => setConfirm("send")}>Send for signing</button>}
          {can("sign") && !editing && <button type="button" className="btn" onClick={() => { setSignError(""); setSigning(true); }}>Sign the lease</button>}
          {can("withdraw") && <button type="button" className="btn btn--ghost" onClick={() => setConfirm("withdraw")}>Take it back to edit</button>}
          {can("download") && <a className="btn btn--ghost" href={`/api/leases/${lease.id}/pdf`}>Download PDF</a>}
          {can("cancel") && !editing && <button type="button" className="link link--danger small" onClick={() => setConfirm("cancel")}>Cancel this lease</button>}
        </div>

        {editing ? (
          <div className="lease-paper"><h2>Edit the lease</h2><p className="muted" style={{ marginBottom: 14 }}>You can change these details until the lease is sent.</p><EditForm lease={lease} onDone={() => setEditing(false)} /></div>
        ) : (
          <article className="lease-paper">
            <div className="lease-paper__eyebrow">RentEasy</div>
            <h2>Lease agreement</h2>
            <p className="muted small" style={{ marginBottom: 8 }}>Agreement no. {lease.id.slice(-8).toUpperCase()}</p>
            <Clause title="The people"><p>This agreement is between <b>{lease.landlordName}</b> (the “Owner”) and <b>{lease.tenantName}</b> (the “Tenant”).</p></Clause>
            <Clause title="The home"><p>{lease.premises}</p></Clause>
            <Clause title="How long">
              <Row label="Starts">{formatDate(lease.startDate)}</Row>
              <Row label="Ends">{lease.endDate ? formatDate(lease.endDate) : "Month to month"}</Row>
              <Row label="Notice to end">{lease.noticePeriodMonths} {lease.noticePeriodMonths === 1 ? "month" : "months"} in writing</Row>
            </Clause>
            <Clause title="Rent and deposit">
              <Row label="Monthly rent">{formatMoney(lease.monthlyRent, currency)}</Row>
              <Row label="Due">On the {ordinal(lease.dueDay)} of every month</Row>
              <Row label="Advance rent">{lease.advanceMonths} {lease.advanceMonths === 1 ? "month" : "months"} ({formatMoney(lease.monthlyRent * lease.advanceMonths, currency)})</Row>
              <Row label="Security deposit">{lease.securityDeposit === null ? "None" : formatMoney(lease.securityDeposit, currency)}</Row>
              <p className="lease-note" style={{ marginTop: 6 }}>The deposit is returned within 30 days of moving out, less any damage or unpaid bills, which the Owner explains. RentEasy does not hold or handle any money.</p>
            </Clause>
            <Clause title="Utilities"><p>{labelOf(UTILITIES, lease.utilities)}</p></Clause>
            <Clause title="House rules">
              <Row label="Pets">{lease.petsAllowed ? "Allowed" : "Not allowed"}</Row>
              <Row label="Smoking">{lease.smokingAllowed ? "Allowed" : "Not allowed"}</Row>
              {lease.houseRules && <p style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{lease.houseRules}</p>}
            </Clause>
            {lease.additionalTerms && <Clause title="Additional terms"><p style={{ whiteSpace: "pre-wrap" }}>{lease.additionalTerms}</p></Clause>}
            <Clause title="Signatures">
              <div className="lease-sign">
                <div className="lease-sign__block">
                  <div className="lease-sign__label">Owner</div>
                  <div className="lease-sign__name" data-empty={!lease.landlordSignedAt}>{lease.landlordSignedAt ? lease.landlordSignedName : "Not yet signed"}</div>
                  <div className="lease-sign__when">{lease.landlordSignedAt ? formatDateTime(lease.landlordSignedAt) : lease.landlordName}</div>
                </div>
                <div className="lease-sign__block">
                  <div className="lease-sign__label">Tenant</div>
                  <div className="lease-sign__name" data-empty={!lease.tenantSignedAt}>{lease.tenantSignedAt ? lease.tenantSignedName : "Not yet signed"}</div>
                  <div className="lease-sign__when">{lease.tenantSignedAt ? formatDateTime(lease.tenantSignedAt) : lease.tenantName}</div>
                </div>
              </div>
            </Clause>
            <p className="lease-note">The typed names above and the time they were signed are the electronic signatures. This is a standard RentEasy template, not legal advice. You may ask a lawyer to review it before signing.</p>
          </article>
        )}
      </div>

      {confirm && (
        <ConfirmModal
          title={confirm === "send" ? "Send for signing?" : confirm === "withdraw" ? "Take it back to a draft?" : "Cancel this lease?"}
          message={confirm === "send" ? `${lease.tenantName.split(" ")[0]} will be told and can read and sign it. You will not be able to change it after this, unless you take it back before anyone signs.` : confirm === "withdraw" ? "It goes back to a draft so you can change it. Nobody has signed yet." : "The lease will be cancelled. You can make a new one afterwards."}
          confirmLabel={confirm === "send" ? "Send" : confirm === "withdraw" ? "Take it back" : "Cancel the lease"}
          danger={confirm === "cancel"}
          busy={act.isPending}
          onConfirm={() => act.mutate(confirm)}
          onClose={() => setConfirm(null)}
        />
      )}
      {signing && (
        <Modal title="Sign the lease" onClose={() => setSigning(false)}>
          <form className="stack" onSubmit={(event) => { event.preventDefault(); setSignError(""); sign.mutate(); }}>
            {signError && <Alert>{signError}</Alert>}
            <p className="muted">Your typed name and the time are your electronic signature. You cannot undo it.</p>
            <div className="lease-box"><span className="muted small">Type your full name exactly as written here</span><br /><b style={{ fontSize: 18 }}>{expectedName}</b></div>
            <Field label="Your full name">{(fieldId) => <input id={fieldId} className="input" required autoComplete="off" value={typedName} onChange={(event) => setTypedName(event.target.value)} />}</Field>
            <label className="check"><input type="checkbox" checked={agree} onChange={(event) => setAgree(event.target.checked)} /> I have read this lease and I agree</label>
            <div className="row row--end">
              <button type="button" className="btn btn--ghost" onClick={() => setSigning(false)}>Cancel</button>
              <button type="submit" className="btn" disabled={!agree || typedName.trim().length < 2 || sign.isPending}>{sign.isPending ? "Signing…" : "Sign"}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
