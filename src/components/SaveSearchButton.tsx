import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { suggestSearchName, type SavedSearch } from "../lib/savedTypes";
import { useToast } from "./Toast";
import { Alert, Field, Modal } from "./ui";
import "../styles/saved.css";

// "Save this search": keeps the filters the person has chosen, and can email them when new homes match.
export function SaveSearchButton({ query, currency }: { query: string; currency: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [alerts, setAlerts] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<SavedSearch | null>(null);

  const save = useMutation({
    mutationFn: () => api.post<SavedSearch>("/saved/searches", { query, name: name.trim() || suggestSearchName(query, currency), alerts }),
    onSuccess: (created) => {
      setSaved(created);
      queryClient.invalidateQueries({ queryKey: ["saved", "searches"] });
      toast.success("Search saved.");
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const start = () => {
    if (!user) return navigate("/login", { state: { from: location.pathname + location.search } });
    setName(suggestSearchName(query, currency));
    setAlerts(true);
    setError("");
    setSaved(null);
    setOpen(true);
  };

  return (
    <>
      <button type="button" className="btn btn--ghost btn--sm" onClick={start}>Save this search</button>
      {open && (
        <Modal title={saved ? "Search saved" : "Save this search"} onClose={() => setOpen(false)}>
          {saved ? (
            <div className="savesearch__done">
              <p>“{saved.name}” is saved. {saved.alerts ? "We will email you when new homes match it." : "Alerts are off, so you will not get emails for it."}</p>
              <div className="row row--end">
                <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>Done</button>
                <Link className="btn" to="/saved?tab=searches" onClick={() => setOpen(false)}>See saved searches</Link>
              </div>
            </div>
          ) : (
            <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
              <p className="muted">We keep the filters you chose, so you can come back to this search in one click.</p>
              {error && <Alert>{error}</Alert>}
              <Field label="Name" hint="You can change it later.">
                {(id) => <input id={id} className="input" value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />}
              </Field>
              <label className="switch">
                <input type="checkbox" role="switch" checked={alerts} onChange={(event) => setAlerts(event.target.checked)} />
                <span className="switch__track" aria-hidden="true" />
                <span>Email me when new homes match</span>
              </label>
              <div className="row row--end">
                <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>Cancel</button>
                <button type="submit" className="btn" disabled={save.isPending || !name.trim()}>{save.isPending ? "Saving…" : "Save search"}</button>
              </div>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
