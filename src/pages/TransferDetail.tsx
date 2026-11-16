import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useToast } from "../components/Toast";
import { propertyKindLabel, TransferKindTag, TransferStatusTag } from "../components/TransferBits";
import { Alert, ConfirmModal, DescriptionList, Empty, Field, FileDrop, Modal, PageHeader, Spinner } from "../components/ui";
import { formatDate, formatDateTime } from "../lib/format";
import { usePageTitle } from "../lib/hooks";
import { KIND_HINT, STAGES, nextStep, stageIndex, viewerRole, type Transfer, type TransferAction } from "../lib/transferTypes";

type Dialog = "accept" | "decline" | "cancel" | "object" | "approve" | "reject" | "complete" | null;

function Stepper({ transfer }: { transfer: Transfer }) {
  const current = stageIndex(transfer.status);
  const ended = current === -1;
  return (
    <ol className="steps" aria-label="Progress" style={{ gridTemplateColumns: "repeat(5, 1fr)" }}>
      {STAGES.map((label, index) => {
        const state = ended ? (index === 0 ? "done" : "todo") : index < current ? "done" : index === current ? "current" : "todo";
        return (
          <li key={label} className={`steps__item steps__item--${state}`} aria-current={state === "current" ? "step" : undefined}>
            <button type="button" disabled>
              <span className="steps__dot">{state === "done" ? "✓" : index + 1}</span>
              <span className="steps__label">{label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export default function TransferDetail() {
  const { id = "" } = useParams();
  const { user, isStaff } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [note, setNote] = useState("");
  const [accepts, setAccepts] = useState(false);
  const [problem, setProblem] = useState("");

  const query = useQuery({ queryKey: ["transfers", id], queryFn: () => api.get<Transfer>(`/transfers/${id}`), retry: false, refetchInterval: 30_000 });
  const transfer = query.data;
  usePageTitle(transfer ? `Transfer of ${transfer.property.name}` : "Ownership transfer");

  const close = () => {
    setDialog(null);
    setNote("");
    setAccepts(false);
    setProblem("");
  };
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["transfers"] });
    queryClient.invalidateQueries({ queryKey: ["admin"] });
    queryClient.invalidateQueries({ queryKey: ["property"] });
    queryClient.invalidateQueries({ queryKey: ["properties"] });
  };

  const act = useMutation({
    mutationFn: (request: { path: string; body?: unknown; message: string }) => api.post<Transfer>(`/transfers/${id}/${request.path}`, request.body ?? {}),
    onSuccess: (_data, request) => {
      toast.success(request.message);
      close();
      refresh();
    },
    onError: (error) => setProblem(errorMessage(error)),
  });

  const upload = useMutation({
    mutationFn: (files: File[]) => {
      const body = new FormData();
      files.forEach((file) => body.append("documents", file));
      return api.post(`/transfers/${id}/documents`, body);
    },
    onSuccess: () => {
      toast.success("Proof uploaded.");
      refresh();
    },
    onError: toast.error,
  });

  if (query.isLoading) return <Spinner />;
  if (query.isError || !transfer) return <div className="container page"><Empty title="Transfer not found">It may belong to someone else, or no longer exist.</Empty></div>;

  const can = (action: TransferAction) => transfer.actions.includes(action);
  const viewer = viewerRole(transfer, user?.id, isStaff);
  const back = isStaff && viewer === "admin" ? { to: "/admin/transfers", label: "← All transfers" } : { to: "/transfers", label: "← My transfers" };
  const noteTooShort = note.trim().length < 5;
  const send = (path: string, message: string, body?: unknown) => { setProblem(""); act.mutate({ path, body, message }); };

  return (
    <div className="container page">
      <p className="small" style={{ marginBottom: 12 }}><Link className="link" to={back.to}>{back.label}</Link></p>
      <PageHeader
        eyebrow={`Ownership transfer · ${transfer.property.code}`}
        title={transfer.property.name}
        subtitle={`${propertyKindLabel(transfer.property.kind)} in ${transfer.property.city}`}
        actions={<><TransferKindTag kind={transfer.kind} /><TransferStatusTag status={transfer.status} /></>}
      />

      <div className="stack stack--lg">
        <Stepper transfer={transfer} />
        <Alert kind={transfer.status === "Completed" ? "ok" : transfer.overdue && viewer === "admin" ? "warn" : "ok"}>{nextStep(transfer, viewer)}</Alert>
        {transfer.status === "OnHold" && transfer.effectiveAt && <Alert kind="warn">Takes effect on <b>{formatDate(transfer.effectiveAt)}</b>. Until then nothing changes.</Alert>}
        {transfer.requiresSuperAdmin && isStaff && !["Completed", "Declined", "Rejected", "Cancelled"].includes(transfer.status) && <Alert kind="warn">This is a whole building, so a super admin must approve it.</Alert>}

        {transfer.actions.some((action) => ["respond", "cancel", "object", "approve", "reject", "complete"].includes(action)) && (
          <div className="panel row">
            {can("respond") && <button type="button" className="btn" onClick={() => setDialog("accept")}>Accept</button>}
            {can("respond") && <button type="button" className="btn btn--ghost" onClick={() => setDialog("decline")}>Decline</button>}
            {can("approve") && <button type="button" className="btn" onClick={() => setDialog("approve")}>Approve</button>}
            {can("reject") && <button type="button" className="btn btn--ghost" onClick={() => setDialog("reject")}>Reject</button>}
            {can("complete") && <button type="button" className="btn btn--ghost" onClick={() => setDialog("complete")}>Complete now</button>}
            {can("object") && <button type="button" className="btn btn--ghost" onClick={() => setDialog("object")}>I object</button>}
            {can("cancel") && <button type="button" className="btn btn--danger btn--sm" onClick={() => setDialog("cancel")}>Cancel transfer</button>}
          </div>
        )}

        <div className="two-col">
          <div className="stack">
            <div className="panel stack">
              <h3>The transfer</h3>
              <p className="muted small">{KIND_HINT[transfer.kind]}</p>
              <DescriptionList
                rows={[
                  ["Current owner", `${transfer.fromOwner.fullName} · ${transfer.fromOwner.email}`],
                  ["New owner", `${transfer.toUser.fullName} · ${transfer.toUser.email}`],
                  ["Started by", transfer.initiatedBy.fullName],
                  ["Started", formatDateTime(transfer.createdAt)],
                  ...(transfer.kind === "claim" && transfer.responseDeadline && transfer.status === "AwaitingResponse" ? ([["Owner must answer by", `${formatDate(transfer.responseDeadline)}${transfer.overdue ? " (overdue)" : ""}`]] as [string, string][]) : []),
                  ...(transfer.respondedAt ? ([["Answered", formatDateTime(transfer.respondedAt)]] as [string, string][]) : []),
                  ["Takes over the tenants and leases", transfer.acceptsTenancies ? "Yes, confirmed" : "Not yet confirmed"],
                  ...(transfer.activeTenancies !== undefined ? ([["Active tenancies", String(transfer.activeTenancies)]] as [string, string][]) : []),
                  ...(transfer.units !== undefined ? ([["Units", String(transfer.units)]] as [string, string][]) : []),
                  ...(transfer.effectiveAt ? ([[transfer.status === "Completed" ? "Took effect" : "Takes effect on", formatDate(transfer.effectiveAt)]] as [string, string][]) : []),
                  ...(transfer.reviewedBy ? ([["Reviewed by", `${transfer.reviewedBy.fullName}${transfer.reviewedAt ? ` · ${formatDate(transfer.reviewedAt)}` : ""}`]] as [string, string][]) : []),
                ]}
              />
            </div>
            {(transfer.message || transfer.responseNote || transfer.decisionNote || transfer.objectionNote) && (
              <div className="panel stack">
                <h3>Notes</h3>
                {transfer.message && <p><b>Message:</b> {transfer.message}</p>}
                {transfer.responseNote && <p><b>Answer:</b> {transfer.responseNote}</p>}
                {transfer.objectionNote && <p><b>Objection:</b> {transfer.objectionNote}</p>}
                {transfer.decisionNote && <p><b>Review:</b> {transfer.decisionNote}</p>}
              </div>
            )}
          </div>

          <aside className="stack">
            <div className="panel stack">
              <h3>Proof</h3>
              <p className="muted small">The deed of sale, the title or a similar document. Only the people in this transfer and the review team can open them.</p>
              {transfer.documents.length === 0 ? (
                <p className="muted small">No documents yet.</p>
              ) : (
                <ul className="docs">
                  {transfer.documents.map((doc) => (
                    <li key={doc.id}>
                      <span>{doc.originalName}</span>
                      {doc.downloadUrl && <a className="link small" href={doc.downloadUrl}>Download</a>}
                    </li>
                  ))}
                </ul>
              )}
              {can("upload") && transfer.documents.length < 5 && (
                <FileDrop accept="application/pdf,image/jpeg,image/png" multiple busy={upload.isPending} label="Add documents (PDF, JPG or PNG, up to 5 in total)" onFiles={(files) => upload.mutate(files)} />
              )}
            </div>
            {isStaff && <p className="small"><Link className="link" to={`/admin/properties/${transfer.property.id}`}>Open the property</Link></p>}
          </aside>
        </div>
      </div>

      {dialog === "accept" && (
        <Modal title={transfer.kind === "handover" ? "Accept this property" : "Confirm this claim"} onClose={close}>
          <form className="stack" onSubmit={(event) => { event.preventDefault(); send("respond", "Accepted. The review team will check the documents.", { action: "accept", acceptsTenancies: transfer.kind === "handover" ? true : undefined, ...(note.trim() ? { note: note.trim() } : {}) }); }}>
            {problem && <Alert>{problem}</Alert>}
            <p className="muted">After you accept, an admin checks the documents and then there is a short waiting period before anything changes.</p>
            {transfer.kind === "handover" && (
              <label className="check"><input type="checkbox" checked={accepts} onChange={(event) => setAccepts(event.target.checked)} /> I accept the existing tenants, leases and deposits</label>
            )}
            <Field label="Note (optional)">{(fid) => <textarea id={fid} className="textarea" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
            <div className="row row--end">
              <button type="button" className="btn btn--ghost" onClick={close}>Cancel</button>
              <button type="submit" className="btn" disabled={act.isPending || (transfer.kind === "handover" && !accepts)}>{act.isPending ? "Working…" : "Accept"}</button>
            </div>
          </form>
        </Modal>
      )}
      {dialog === "decline" && (
        <Modal title="Decline this transfer" onClose={close}>
          <form className="stack" onSubmit={(event) => { event.preventDefault(); send("respond", "Declined. Nothing changes.", { action: "decline", ...(note.trim() ? { note: note.trim() } : {}) }); }}>
            {problem && <Alert>{problem}</Alert>}
            <Field label="Reason (optional)">{(fid) => <textarea id={fid} className="textarea" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
            <div className="row row--end">
              <button type="button" className="btn btn--ghost" onClick={close}>Back</button>
              <button type="submit" className="btn btn--danger" disabled={act.isPending}>{act.isPending ? "Working…" : "Decline"}</button>
            </div>
          </form>
        </Modal>
      )}
      {(dialog === "object" || dialog === "reject") && (
        <Modal title={dialog === "object" ? "Object to this transfer" : "Reject this transfer"} onClose={close}>
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              if (dialog === "object") send("object", "Your objection was sent. The transfer is back in review.", { note: note.trim() });
              else send("review", "Transfer rejected.", { action: "reject", note: note.trim() });
            }}
          >
            {problem && <Alert>{problem}</Alert>}
            <p className="muted">{dialog === "object" ? "Say what is wrong. The transfer goes back to the review team and the waiting period stops." : "Both people are told, with your reason."}</p>
            <Field label="Reason" hint="At least 5 characters.">{(fid) => <textarea id={fid} className="textarea" required maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
            <div className="row row--end">
              <button type="button" className="btn btn--ghost" onClick={close}>Back</button>
              <button type="submit" className="btn btn--danger" disabled={act.isPending || noteTooShort}>{act.isPending ? "Working…" : dialog === "object" ? "Send objection" : "Reject"}</button>
            </div>
          </form>
        </Modal>
      )}
      {dialog === "approve" && (
        <Modal title="Approve this transfer" onClose={close}>
          <form className="stack" onSubmit={(event) => { event.preventDefault(); send("review", "Approved. The waiting period has started.", { action: "approve", ...(note.trim() ? { note: note.trim() } : {}) }); }}>
            {problem && <Alert>{problem}</Alert>}
            <p className="muted">The property moves to {transfer.toUser.fullName} when the waiting period ends. {transfer.fromOwner.fullName} can still object until then.</p>
            <Field label="Note (optional)">{(fid) => <textarea id={fid} className="textarea" maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
            <div className="row row--end">
              <button type="button" className="btn btn--ghost" onClick={close}>Back</button>
              <button type="submit" className="btn" disabled={act.isPending}>{act.isPending ? "Working…" : "Approve"}</button>
            </div>
          </form>
        </Modal>
      )}
      {dialog === "cancel" && (
        <ConfirmModal
          title="Cancel this transfer?"
          confirmLabel="Cancel transfer"
          danger
          busy={act.isPending}
          message={<>{problem && <Alert>{problem}</Alert>}<p>Both people are told and nothing changes. You can start a new transfer later.</p></>}
          onConfirm={() => send("cancel", "Transfer cancelled.")}
          onClose={close}
        />
      )}
      {dialog === "complete" && (
        <ConfirmModal
          title="Complete this transfer now?"
          confirmLabel="Complete now"
          busy={act.isPending}
          message={<>{problem && <Alert>{problem}</Alert>}<p>The property moves to {transfer.toUser.fullName} straight away, without waiting for the end of the waiting period.</p></>}
          onConfirm={() => send("complete", "Transfer completed.")}
          onClose={close}
        />
      )}
    </div>
  );
}
