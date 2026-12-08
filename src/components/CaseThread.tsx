import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import type { CaseMessage, Thread } from "../lib/caseTypes";
import { formatDate } from "../lib/format";
import { Alert } from "./ui";
import "../styles/cases.css";

interface Props {
  caseId: string;
  thread: Thread;
  messages: CaseMessage[];
  // False when the case is finished or the person may not write here.
  canWrite: boolean;
  placeholder?: string;
  // Shown above the box when there are no messages yet.
  emptyText?: string;
}

const timeOf = (iso: string) => `${formatDate(iso)}, ${new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;

// One conversation of a rental case: the messages, and a box to write a new one with up to three files.
export default function CaseThread({ caseId, thread, messages, canWrite, placeholder, emptyText }: Props) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // Show the newest message first, like any chat.
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; }, [messages.length, thread]);

  const send = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.append("thread", thread);
      form.append("body", body.trim());
      for (const file of files) form.append("files", file);
      return api.post(`/cases/${caseId}/messages`, form);
    },
    onSuccess: () => {
      setBody("");
      setFiles([]);
      setError("");
      queryClient.invalidateQueries({ queryKey: ["case", caseId] });
      queryClient.invalidateQueries({ queryKey: ["cases"] });
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  return (
    <div className="casethread">
      <div className="casethread__list" aria-live="polite" ref={list}>
        {messages.length === 0 && <p className="muted small casethread__empty">{emptyText ?? "No messages yet."}</p>}
        {messages.map((message) =>
          message.authorKind === "system" ? (
            <div key={message.id} className="casemsg casemsg--system">
              <span>{message.body}</span>
              <time>{timeOf(message.createdAt)}</time>
            </div>
          ) : (
            <div key={message.id} className={`casemsg${message.mine ? " casemsg--mine" : ""} casemsg--${message.authorKind}`}>
              <div className="casemsg__head">
                <b>{message.mine ? "You" : message.authorName}</b>
                <time>{timeOf(message.createdAt)}</time>
              </div>
              <p>{message.body}</p>
              {message.masked && <p className="casemsg__note">Contact details were hidden. Everything goes through RentEasy.</p>}
              {message.files.length > 0 && (
                <ul className="casemsg__files">
                  {message.files.map((file) => (
                    <li key={file.id}>
                      {file.downloadUrl ? <a className="link small" href={file.downloadUrl}>{file.originalName}</a> : file.originalName}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        )}
      </div>
      {canWrite && (
        <form
          className="casethread__form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!body.trim() && files.length === 0) return setError("Write a message or attach a file");
            setError("");
            send.mutate();
          }}
        >
          {error && <Alert>{error}</Alert>}
          <label className="sr-only" htmlFor={`thread-${thread}`}>Message</label>
          <textarea id={`thread-${thread}`} className="textarea" rows={3} maxLength={3000} placeholder={`${placeholder ?? "Write a message"} (Ctrl or Cmd + Enter to send)`} value={body} onChange={(event) => setBody(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} />
          <div className="row row--between casethread__tools">
            <span className="row" style={{ gap: 10 }}>
              <input ref={input} type="file" multiple hidden accept="application/pdf,image/jpeg,image/png" onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, 3))} />
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => input.current?.click()}>Attach a file</button>
              {files.length > 0 && <span className="muted small">{files.map((file) => file.name).join(", ")}</span>}
            </span>
            <button type="submit" className="btn" disabled={send.isPending}>{send.isPending ? "Sending…" : "Send"}</button>
          </div>
        </form>
      )}
    </div>
  );
}
