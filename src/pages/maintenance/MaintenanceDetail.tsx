import MessagePanel from "../../components/MessagePanel";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { useToast } from "../../components/Toast";
import MaintenanceStatusTag from "../../components/MaintenanceStatusTag";
import { Alert, ConfirmModal, Empty, Field, FileDrop, Modal, PageHeader, Spinner } from "../../components/ui";
import { formatDateTime } from "../../lib/format";
import { peso } from "../../lib/financeTypes";
import { usePageTitle } from "../../lib/hooks";
import {
  CATEGORY_LABEL, FILE_ACCEPT, MAX_FILE_MB, MAX_FILES, PRIORITY_LABEL, STAGES, STATUS_ACTIONS, nextStep, stageIndex, viewerSide,
  type MaintenanceComment, type MaintenanceItem, type MaintenanceStatus,
} from "../../lib/maintenanceTypes";
import type { FileItem } from "../../lib/types";
import "../../styles/maintenance.css";

const SYSTEM_TEXT: Record<MaintenanceStatus, string> = {
  Open: "reopened the request",
  Acknowledged: "marked it as received",
  InProgress: "said work has started",
  Resolved: "marked it as fixed",
  Closed: "confirmed it is fixed and closed it",
  Cancelled: "cancelled the request",
};

function Stepper({ item, reopened }: { item: MaintenanceItem; reopened: boolean }) {
  if (item.status === "Cancelled") return <div className="mt-cancelled">This request was cancelled{item.closedAt ? ` on ${formatDateTime(item.closedAt)}` : ""}.</div>;
  const current = stageIndex(item.status);
  return (
    <div className="stack stack--sm">
      <ol className="steps mt-steps" aria-label="Progress" style={{ gridTemplateColumns: "repeat(5, 1fr)" }}>
        {STAGES.map((label, index) => {
          const state = index < current ? "done" : index === current ? "current" : "todo";
          return (
            <li key={label} className={`steps__item steps__item--${state}`} aria-current={state === "current" ? "step" : undefined}>
              <button type="button" disabled>
                <span className="steps__dot">{state === "done" || (index === current && current === 4) ? "✓" : index + 1}</span>
                <span className="steps__label">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {reopened && item.status === "Open" && <span className="muted small">This request was reopened because the problem was not fixed.</span>}
    </div>
  );
}

function Photos({ files, onRemove }: { files: FileItem[]; onRemove?: (file: FileItem) => void }) {
  const [viewing, setViewing] = useState<FileItem | null>(null);
  const remove = onRemove && (
    (file: FileItem) => <button type="button" className="mt-gallery__remove" aria-label={`Remove ${file.originalName}`} title="Remove" onClick={() => onRemove(file)}>✕</button>
  );
  return (
    <>
      <div className="mt-gallery">
        {files.map((file) => (
          <div key={file.id} className="mt-gallery__item">
            {file.mimeType.startsWith("image/") && file.downloadUrl ? (
              <button type="button" aria-label={`Open ${file.originalName}`} onClick={() => setViewing(file)}>
                <img src={file.downloadUrl} alt={file.originalName} loading="lazy" />
              </button>
            ) : (
              <a href={file.downloadUrl ?? "#"} download>{file.originalName}</a>
            )}
            {remove?.(file)}
          </div>
        ))}
      </div>
      {viewing?.downloadUrl && (
        <div className="mt-viewer" role="dialog" aria-modal="true" aria-label="Photo viewer" onClick={() => setViewing(null)}>
          <button type="button" className="btn btn--sm" onClick={() => setViewing(null)}>Close</button>
          <img src={viewing.downloadUrl} alt={viewing.originalName} onClick={(event) => event.stopPropagation()} />
        </div>
      )}
    </>
  );
}

function Thread({ comments }: { comments: MaintenanceComment[] }) {
  if (comments.length === 0) return <p className="muted">No messages yet. Use the box below to write to the other side.</p>;
  return (
    <div className="mt-thread">
      {comments.map((comment) =>
        comment.statusChange ? (
          <div key={comment.id} className="mt-system">
            <span><b>{comment.author.fullName}</b> ({comment.author.role}) {SYSTEM_TEXT[comment.statusChange]} · {formatDateTime(comment.createdAt)}</span>
            {comment.message && <em>“{comment.message}”</em>}
          </div>
        ) : (
          <div key={comment.id} className={`mt-msg${comment.mine ? " mt-msg--mine" : ""}`}>
            <div className="mt-msg__who"><b>{comment.author.fullName}</b> · {comment.author.role} · {formatDateTime(comment.createdAt)}</div>
            <p>{comment.message}</p>
          </div>
        ),
      )}
    </div>
  );
}

type RepairDialog = null | "estimate" | "cost" | "agree" | "decline";

const APPROVAL_TEXT: Record<string, string> = { NotAsked: "Not priced yet", NotNeeded: "Going ahead", Asked: "Waiting for the owner", Approved: "The owner agreed", Declined: "The owner declined" };

// Price the job, record what it cost, or answer the owner's question. RentEasy stays in the middle of all three.
function RepairDialogs({ item, dialog, onClose, done }: { item: MaintenanceItem; dialog: RepairDialog; onClose: () => void; done: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState(String(dialog === "cost" ? item.repair.estimate ?? "" : item.repair.estimate ?? ""));
  const [vendor, setVendor] = useState(item.repair.vendor ?? "");
  const [payer, setPayer] = useState<"owner" | "tenant">(item.repair.payer ?? "owner");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const send = useMutation({
    mutationFn: () => {
      if (dialog === "estimate") return api.post(`/maintenance/${item.id}/estimate`, { amount: Number(amount), vendor: vendor.trim() || undefined, payer });
      if (dialog === "cost") return api.post(`/maintenance/${item.id}/cost`, { amount: Number(amount), payer, note: note.trim() || undefined, vendor: vendor.trim() || undefined });
      return api.post(`/maintenance/${item.id}/decision`, { decision: dialog === "agree" ? "approve" : "decline", note: note.trim() || undefined });
    },
    onSuccess: () => { toast.success(dialog === "estimate" ? "Saved. The owner was told or asked." : dialog === "cost" ? "The cost was recorded." : "Thank you. RentEasy was told."); done(); onClose(); },
    onError: (caught) => setError(errorMessage(caught)),
  });
  if (!dialog) return null;
  const title = dialog === "estimate" ? "Price the job" : dialog === "cost" ? "Record what it cost" : dialog === "agree" ? "Agree to this repair" : "Do not agree";
  return (
    <Modal title={title} onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); send.mutate(); }}>
        {error && <Alert>{error}</Alert>}
        {dialog === "agree" && <p>RentEasy will arrange this repair for about <b>{peso(item.repair.estimate ?? 0)}</b>. The real cost comes off your next payout and is listed on your statement.</p>}
        {dialog === "decline" && <p>RentEasy will not go ahead at this price. Tell us why, so we can find another way.</p>}
        {(dialog === "estimate" || dialog === "cost") && (
          <>
            <p className="muted">{dialog === "estimate" ? "Up to the limit in Finance settings the repair goes ahead on its own. Above it, the owner is asked first." : "What RentEasy paid for the work. The owner’s share comes off their next payout. Tenant damage is billed to the tenant."}</p>
            <div className="grid-2">
              <Field label={dialog === "estimate" ? "Price (PHP)" : "What it cost (PHP)"}>{(id) => <input id={id} className="input" type="number" min={1} step="0.01" required autoFocus value={amount} onChange={(event) => setAmount(event.target.value)} />}</Field>
              <Field label="Who does the work" hint="Only the team sees this.">{(id) => <input id={id} className="input" maxLength={120} value={vendor} onChange={(event) => setVendor(event.target.value)} />}</Field>
            </div>
            <Field label="Who pays">{(id) => <select id={id} className="select" value={payer} onChange={(event) => setPayer(event.target.value as "owner" | "tenant")}><option value="owner">The owner (normal wear and tear)</option><option value="tenant">The tenant (they damaged it)</option></select>}</Field>
          </>
        )}
        {(dialog === "cost" && payer === "tenant") && <Field label="What did the tenant damage?" hint="The tenant sees this on their bill.">{(id) => <input id={id} className="input" required maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>}
        {(dialog === "agree" || dialog === "decline") && <Field label={dialog === "agree" ? "A note for RentEasy (optional)" : "Why not?"}>{(id) => <textarea id={id} className="textarea" maxLength={300} required={dialog === "decline"} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>}
        <div className="row row--end"><button type="button" className="btn btn--ghost" onClick={onClose}>Back</button><button className="btn" disabled={send.isPending}>{send.isPending ? "Saving…" : title}</button></div>
      </form>
    </Modal>
  );
}

function RepairPanel({ item, open }: { item: MaintenanceItem; open: (dialog: RepairDialog) => void }) {
  const side = viewerSide(item);
  const r = item.repair;
  const can = (action: string) => item.actions.includes(action);
  const hasMoney = r.estimate !== null || r.cost !== null;
  if (!hasMoney && !can("estimate")) return null;
  return (
    <section className="panel stack stack--sm">
      <h3>The repair and its cost</h3>
      {r.approval && r.approval !== "NotAsked" && <p><span className={`tag ${r.approval === "Declined" ? "tag--bad" : r.approval === "Asked" ? "tag--pending" : "tag--ok"}`}>{APPROVAL_TEXT[r.approval]}</span></p>}
      <dl className="dl">
        {r.estimate !== null && <><dt>Price</dt><dd>{peso(r.estimate)}</dd></>}
        {r.vendor && <><dt>Who does the work</dt><dd>{r.vendor}</dd></>}
        {r.cost !== null && <><dt>What it cost</dt><dd>{peso(r.cost)}</dd></>}
        {r.payer && r.cost !== null && <><dt>Paid by</dt><dd>{r.payer === "owner" ? "The owner, taken off their payout" : "The tenant, billed for damage"}</dd></>}
        {r.costNote && <><dt>Note</dt><dd>{r.costNote}</dd></>}
        {r.approvalNote && <><dt>Owner’s note</dt><dd>{r.approvalNote}</dd></>}
      </dl>
      {side === "tenant" && r.billId && <Link className="link small" to={`/my-bills/${r.billId}`}>See the bill for this repair</Link>}
      {can("decide") && <div className="row" style={{ gap: 8 }}><button type="button" className="btn" onClick={() => open("agree")}>Agree to {peso(r.estimate ?? 0)}</button><button type="button" className="btn btn--ghost" onClick={() => open("decline")}>I do not agree</button></div>}
      {side === "team" && (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {can("estimate") && r.cost === null && <button type="button" className="btn btn--ghost" onClick={() => open("estimate")}>{r.estimate === null ? "Price the job" : "Change the price"}</button>}
          {can("cost") && r.cost === null && <button type="button" className="btn btn--ghost" onClick={() => open("cost")}>Record what it cost</button>}
        </div>
      )}
    </section>
  );
}

export default function MaintenanceDetail({ openId }: { openId?: string }) {
  const params = useParams();
  const id = openId ?? params.id ?? "";
  const toast = useToast();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [dialog, setDialog] = useState<MaintenanceStatus | null>(null);
  const [note, setNote] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [repairDialog, setRepairDialog] = useState<RepairDialog>(null);

  const query = useQuery({ queryKey: ["maintenance", "detail", id], queryFn: () => api.get<MaintenanceItem>(`/maintenance/${id}`), retry: false });
  usePageTitle(query.data ? query.data.title : "Maintenance request");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["maintenance"] });

  const comment = useMutation({
    mutationFn: () => api.post(`/maintenance/${id}/comments`, { message: message.trim() }),
    onSuccess: () => { setMessage(""); refresh(); },
    onError: toast.error,
  });
  const change = useMutation({
    mutationFn: (status: MaintenanceStatus) => api.post(`/maintenance/${id}/status`, { status, ...(note.trim() ? { note: note.trim() } : {}) }),
    onSuccess: (_data, status) => {
      toast.success(status === "Closed" ? "Thank you. The request is closed." : "Updated. The other side was told.");
      setDialog(null); setNote(""); setDialogError(""); refresh();
    },
    onError: (error) => setDialogError(errorMessage(error)),
  });
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      const body = new FormData();
      files.forEach((file) => body.append("photos", file));
      return api.post(`/maintenance/${id}/photos`, body);
    },
    onSuccess: () => { toast.success("Photos added."); refresh(); },
    onError: toast.error,
  });

  const [removing, setRemoving] = useState<FileItem | null>(null);
  const removePhoto = useMutation({
    mutationFn: (fileId: string) => api.delete(`/maintenance/${id}/photos/${fileId}`),
    onSuccess: () => { toast.success("The photo was removed."); setRemoving(null); refresh(); },
    onError: (error) => { toast.error(error); setRemoving(null); },
  });

  if (query.isLoading) return <Spinner />;
  if (query.isError || !query.data) return <div className="container page"><Empty title="Request not found"><p>It may have been removed, or it belongs to someone else.</p><p style={{ marginTop: 14 }}><Link className="btn" to="/maintenance">Back to maintenance</Link></p></Empty></div>;

  const item = query.data;
  const side = viewerSide(item);
  const can = (action: string) => item.actions.includes(action);
  const statusButtons = item.actions.filter((action) => action.startsWith("status:")).map((action) => action.slice(7) as MaintenanceStatus);
  const reopened = (item.comments ?? []).some((entry) => entry.statusChange === "Open");
  const config = dialog ? STATUS_ACTIONS[dialog] : null;
  const files = item.files ?? [];

  return (
    <div className="container page">
      <p className="small" style={{ marginBottom: 12 }}><Link className="link" to="/maintenance">← Maintenance</Link></p>
      <PageHeader
        eyebrow={`${item.property.name} · Unit ${item.unit.unitNumber} · ${CATEGORY_LABEL[item.category]}`}
        title={item.title}
        subtitle={`Reported by ${item.reportedBy.fullName} on ${formatDateTime(item.createdAt)}`}
        actions={<>{item.priority === "urgent" && <span className="tag tag--urgent">{PRIORITY_LABEL.urgent}</span>}{item.priority === "low" && <span className="tag">Low priority</span>}<MaintenanceStatusTag status={item.status} /></>}
      />
      <div className="stack">
        <Stepper item={item} reopened={reopened} />
        <div className="mt-todo">
        <div className={`mt-next${item.priority === "urgent" && item.status !== "Closed" && item.status !== "Cancelled" ? " mt-next--urgent" : ""}`}>{nextStep(item, side)}</div>

        {statusButtons.length > 0 && (
          <div className="mt-actions">
            {statusButtons.map((status) => {
              const action = STATUS_ACTIONS[status];
              return action ? <button key={status} type="button" className={`btn${action.danger ? " btn--danger" : action.primary ? "" : " btn--ghost"}`} onClick={() => { setNote(""); setDialogError(""); setDialog(status); }}>{action.label}</button> : null;
            })}
          </div>
        )}
        </div>

        <div className="mt-layout">
          <div className="stack">
            <section className="panel stack stack--sm mt-photos">
              <h3>What was reported</h3>
              <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.description}</p>
              {files.length > 0 && <Photos files={files} onRemove={can("removephoto") ? setRemoving : undefined} />}
              {can("upload") && files.length < MAX_FILES && (
                <FileDrop accept={FILE_ACCEPT} multiple busy={upload.isPending} label={`Add photos (JPG, PNG or PDF, up to ${MAX_FILE_MB} MB each). ${files.length} of ${MAX_FILES} added.`} onFiles={(picked) => upload.mutate(picked.slice(0, MAX_FILES - files.length))} />
              )}
            </section>
            <RepairPanel item={item} open={setRepairDialog} />
            <MessagePanel count={(item.comments ?? []).filter((c) => !c.statusChange).length} latest={(() => { const last = [...(item.comments ?? [])].reverse().find((c) => !c.statusChange); return last ? `last from ${last.author.fullName}` : undefined; })()} className="panel stack stack--sm">
              <h3>Messages</h3>
              <Thread comments={item.comments ?? []} />
              {can("comment") ? (
                <form className="stack stack--sm" onSubmit={(event) => { event.preventDefault(); if (message.trim()) comment.mutate(); }}>
                  <Field label="Write a message">
                    {(fieldId) => <textarea id={fieldId} className="textarea" maxLength={2000} placeholder="Ask a question or give an update" value={message} onChange={(event) => setMessage(event.target.value)} />}
                  </Field>
                  <div className="row row--end"><button type="submit" className="btn" disabled={comment.isPending || !message.trim()}>{comment.isPending ? "Sending…" : "Send message"}</button></div>
                </form>
              ) : (
                <p className="muted small">This request is finished, so messages are closed.</p>
              )}
            </MessagePanel>
          </div>
          <aside className="mt-aside">
            <div className="panel stack stack--sm">
              <h4>Details</h4>
              <dl className="dl">
                <dt>Home</dt><dd>{item.property.name}, unit {item.unit.unitNumber}</dd>
                <dt>Kind of problem</dt><dd>{CATEGORY_LABEL[item.category]}</dd>
                <dt>Priority</dt><dd>{PRIORITY_LABEL[item.priority]}</dd>
                <dt>Reported</dt><dd>{formatDateTime(item.createdAt)}</dd>
                {item.resolvedAt && <><dt>Marked fixed</dt><dd>{formatDateTime(item.resolvedAt)}</dd></>}
                {item.closedAt && <><dt>Closed</dt><dd>{formatDateTime(item.closedAt)}</dd></>}
              </dl>
            </div>
            <div className="panel stack stack--sm">
              <h4>How this works</h4>
              <p className="muted small">The tenant reports a problem. RentEasy arranges the repair, so the tenant and the owner never have to chase each other. Small jobs go ahead on their own. If the price is high, the owner is asked first. The tenant confirms it is fixed, and the request closes. If nobody replies for 7 days after it is marked as fixed, it closes by itself.</p>
            </div>
          </aside>
        </div>
      </div>

      {removing && (
        <ConfirmModal title="Remove this photo?" confirmLabel="Remove photo" danger busy={removePhoto.isPending} onClose={() => setRemoving(null)} onConfirm={() => removePhoto.mutate(removing.id)} message={<>“{removing.originalName}” will be deleted for everyone on this request. This cannot be undone.</>} />
      )}
      <RepairDialogs key={repairDialog ?? "none"} item={item} dialog={repairDialog} onClose={() => setRepairDialog(null)} done={refresh} />
      {dialog && config && (
        <Modal title={config.title} onClose={() => setDialog(null)}>
          <form className="stack" onSubmit={(event) => { event.preventDefault(); if (config.noteRequired && note.trim().length === 0) return setDialogError("Please say what is still wrong."); setDialogError(""); change.mutate(dialog); }}>
            {dialogError && <Alert>{dialogError}</Alert>}
            <Field label={config.noteLabel}>{(fieldId) => <textarea id={fieldId} className="textarea" maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
            <div className="row row--end">
              <button type="button" className="btn btn--ghost" onClick={() => setDialog(null)}>Back</button>
              <button type="submit" className={`btn${config.danger ? " btn--danger" : ""}`} disabled={change.isPending}>{change.isPending ? "Working…" : config.label}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
