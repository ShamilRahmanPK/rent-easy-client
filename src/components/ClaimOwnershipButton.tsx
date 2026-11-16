import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import type { Transfer } from "../lib/transferTypes";
import { Alert, Field, Modal } from "./ui";

// Someone who now owns a listed property applies to take it over. Put it on the listing page.
export default function ClaimOwnershipButton({ propertyId, propertyName }: { propertyId: string; propertyName: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [accepts, setAccepts] = useState(false);
  const [error, setError] = useState("");

  const claim = useMutation({
    mutationFn: () => api.post<Transfer>(`/properties/${propertyId}/claims`, { message: message.trim(), acceptsTenancies: true }),
    onSuccess: (transfer) => {
      queryClient.invalidateQueries({ queryKey: ["transfers"] });
      setOpen(false);
      navigate(`/transfers/${transfer.id}`);
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const onClick = () => {
    if (!user) return navigate("/login", { state: { from: location.pathname } });
    setError("");
    setOpen(true);
  };

  return (
    <>
      <button type="button" className="link small" onClick={onClick}>Is this your property? Claim ownership</button>
      {open && (
        <Modal title="Claim ownership" onClose={() => setOpen(false)}>
          <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); claim.mutate(); }}>
            <p className="muted">Use this if you now own <b>{propertyName}</b>, for example because you bought it from the person who listed it.</p>
            <ol className="muted small" style={{ margin: 0, paddingLeft: 18 }}>
              <li>The current owner has 14 days to answer. If they do not, an admin can decide.</li>
              <li>You upload proof, such as the deed of sale or a title in your name.</li>
              <li>An admin checks the documents, then there is a short waiting period before anything changes.</li>
            </ol>
            {error && <Alert>{error}</Alert>}
            <Field label="Why are you the rightful owner?" hint="At least 10 characters.">
              {(id) => <textarea id={id} className="textarea" required minLength={10} maxLength={1000} value={message} onChange={(event) => setMessage(event.target.value)} />}
            </Field>
            <label className="check">
              <input type="checkbox" checked={accepts} onChange={(event) => setAccepts(event.target.checked)} />
              I accept the existing tenants, leases and deposits
            </label>
            <div className="row row--end">
              <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="btn" disabled={claim.isPending || !accepts || message.trim().length < 10}>{claim.isPending ? "Sending…" : "Send claim"}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
