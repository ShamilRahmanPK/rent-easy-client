import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import type { Transfer } from "../lib/transferTypes";
import { Alert, Field, Modal } from "./ui";

// The owner hands a property to another registered person. Put it on the property's manage screen.
export default function TransferOwnershipButton({ property }: { property: { id: string; name: string } }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [toEmail, setToEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const start = useMutation({
    mutationFn: () => api.post<Transfer>(`/properties/${property.id}/transfers`, { toEmail: toEmail.trim().toLowerCase(), ...(message.trim() ? { message: message.trim() } : {}) }),
    onSuccess: (transfer) => {
      queryClient.invalidateQueries({ queryKey: ["transfers"] });
      setOpen(false);
      navigate(`/transfers/${transfer.id}`);
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  return (
    <>
      <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setError(""); setOpen(true); }}>Transfer ownership</button>
      {open && (
        <Modal title="Transfer ownership" onClose={() => setOpen(false)}>
          <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); start.mutate(); }}>
            <p className="muted">Give <b>{property.name}</b> to another person who already has a RentEasy account.</p>
            <ol className="muted small" style={{ margin: 0, paddingLeft: 18 }}>
              <li>They accept, and agree to take over the tenants, leases and deposits as they are.</li>
              <li>You upload proof, such as the deed of sale or the title.</li>
              <li>An admin checks the documents.</li>
              <li>After a short waiting period, the property moves to them. You can still object during it.</li>
            </ol>
            {error && <Alert>{error}</Alert>}
            <Field label="New owner's email" hint="They must have verified their email and added their ID.">
              {(id) => <input id={id} className="input" type="email" required value={toEmail} onChange={(event) => setToEmail(event.target.value)} />}
            </Field>
            <Field label="Message (optional)">
              {(id) => <textarea id={id} className="textarea" maxLength={1000} value={message} onChange={(event) => setMessage(event.target.value)} />}
            </Field>
            <div className="row row--end">
              <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="btn" disabled={start.isPending}>{start.isPending ? "Sending…" : "Start transfer"}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
