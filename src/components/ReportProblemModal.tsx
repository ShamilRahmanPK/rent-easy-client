import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { Alert, Field, FileDrop, Modal } from "./ui";
import { useToast } from "./Toast";
import { CATEGORY_OPTIONS, FILE_ACCEPT, MAX_FILE_MB, MAX_FILES, PRIORITY_OPTIONS, type MaintenanceCategory, type MaintenanceItem, type MaintenancePriority } from "../lib/maintenanceTypes";
import "../styles/maintenance.css";

// A tenant describes a problem in their home. The owner and the RentEasy team are told.
export default function ReportProblemModal({ tenancyId, onClose, onCreated }: { tenancyId?: string; onClose: () => void; onCreated?: (id: string) => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<MaintenanceCategory>("plumbing");
  const [priority, setPriority] = useState<MaintenancePriority>("normal");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");

  const addFiles = (picked: File[]) => {
    const tooBig = picked.find((file) => file.size > MAX_FILE_MB * 1024 * 1024);
    if (tooBig) return setError(`“${tooBig.name}” is bigger than ${MAX_FILE_MB} MB.`);
    setError("");
    setFiles((current) => [...current, ...picked].slice(0, MAX_FILES));
  };

  const send = useMutation({
    mutationFn: async () => {
      const created = await api.post<MaintenanceItem>("/maintenance", { ...(tenancyId ? { tenancyId } : {}), category, priority, title: title.trim(), description: description.trim() });
      // The report exists from here on, so a problem with the photos is reported without losing it.
      let photoProblem = "";
      if (files.length > 0) {
        try {
          const body = new FormData();
          files.forEach((file) => body.append("photos", file));
          await api.post(`/maintenance/${created.id}/photos`, body);
        } catch (caught) {
          photoProblem = errorMessage(caught);
        }
      }
      return { id: created.id, photoProblem };
    },
    onSuccess: ({ id, photoProblem }) => {
      queryClient.invalidateQueries({ queryKey: ["maintenance"] });
      if (photoProblem) toast.error(`Your report was sent, but the photos were not added: ${photoProblem}`);
      else toast.success("Sent. Your owner and the RentEasy team were told.");
      onClose();
      onCreated?.(id);
      navigate(`/maintenance/${id}`);
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (title.trim().length < 3) return setError("Give the problem a short title.");
    if (description.trim().length < 5) return setError("Describe the problem in a few words.");
    send.mutate();
  };

  return (
    <Modal title="Report a problem" onClose={onClose} wide>
      <form className="stack" onSubmit={submit}>
        <p className="muted">Tell us what is wrong. Your owner and the RentEasy team will be told straight away, and you can follow the repair on the next page.</p>
        {error && <Alert>{error}</Alert>}
        <div className="grid-2">
          <Field label="What is it about?" hint={CATEGORY_OPTIONS.find((option) => option.value === category)?.hint}>
            {(id) => (
              <select id={id} className="select" value={category} onChange={(event) => setCategory(event.target.value as MaintenanceCategory)}>
                {CATEGORY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            )}
          </Field>
          <Field label="Short title">
            {(id) => <input id={id} className="input" required maxLength={160} placeholder="For example: Kitchen sink is leaking" value={title} onChange={(event) => setTitle(event.target.value)} />}
          </Field>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <legend className="label" style={{ marginBottom: 6 }}>How urgent is it?</legend>
          <div className="mt-priority">
            {PRIORITY_OPTIONS.map((option) => (
              <label key={option.value} className={option.value === "urgent" ? "is-urgent" : undefined}>
                <input type="radio" name="priority" value={option.value} checked={priority === option.value} onChange={() => setPriority(option.value)} />
                <b>{option.label}</b>
                <span>{option.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="What is happening?" hint="Where it is, since when, and anything you already tried.">
          {(id) => <textarea id={id} className="textarea" required maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} />}
        </Field>
        <div className="stack stack--sm">
          <span className="label">Photos (optional)</span>
          {files.length > 0 && (
            <div className="mt-files">
              {files.map((file, index) => (
                <span key={`${file.name}-${index}`} className="mt-files__item">
                  <span>{file.name}</span>
                  <button type="button" className="link small" onClick={() => setFiles((current) => current.filter((_, position) => position !== index))}>Remove</button>
                </span>
              ))}
            </div>
          )}
          {files.length < MAX_FILES && <FileDrop accept={FILE_ACCEPT} multiple label={`Add photos (JPG, PNG or PDF, up to ${MAX_FILE_MB} MB each). ${files.length} of ${MAX_FILES} added.`} onFiles={addFiles} />}
        </div>
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" disabled={send.isPending}>{send.isPending ? "Sending…" : "Send the report"}</button>
        </div>
      </form>
    </Modal>
  );
}
