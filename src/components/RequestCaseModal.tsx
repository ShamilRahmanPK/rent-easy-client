import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api, errorMessage } from "../api/client";
import { useToast } from "./Toast";
import { Alert, Field, Modal } from "./ui";
import { formatMoney } from "../lib/format";
import "../styles/renter-case.css";

interface Props {
  unitId: string;
  homeName: string;
  monthlyRent: number;
  currency: string;
  onClose: () => void;
}

// A rent request goes to RentEasy, not to the owner. A few details help the team start without a long back and forth.
export default function RequestCaseModal({ unitId, homeName, monthlyRent, currency, onClose }: Props) {
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const config = useQuery({ queryKey: ["public", "config"], queryFn: () => api.get<{ currency: string; advanceMonths?: number; holdDays?: number }>("/public/config"), staleTime: 5 * 60_000 });
  const [form, setForm] = useState({ message: "", moveInDate: "", occupants: "", hasPets: "", occupation: "", leaseMonths: "" });
  const [problem, setProblem] = useState<{ text: string; needsProfile: boolean } | null>(null);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });

  const send = useMutation({
    mutationFn: () =>
      api.post<{ id: string }>(`/units/${unitId}/rent-requests`, {
        ...(form.message.trim() ? { message: form.message.trim() } : {}),
        ...(form.moveInDate ? { moveInDate: form.moveInDate } : {}),
        ...(form.occupants ? { occupants: Number(form.occupants) } : {}),
        ...(form.hasPets ? { hasPets: form.hasPets === "yes" } : {}),
        ...(form.occupation.trim() ? { occupation: form.occupation.trim() } : {}),
        ...(form.leaseMonths ? { leaseMonths: Number(form.leaseMonths) } : {}),
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["cases"] });
      toast.success("Request sent. The RentEasy team will take it from here.");
      onClose();
      navigate(`/cases/${created.id}`);
    },
    onError: (error) => setProblem({ text: errorMessage(error), needsProfile: error instanceof ApiError && error.status === 422 }),
  });

  const months = config.data?.advanceMonths ?? 1;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setProblem(null);
    send.mutate();
  };

  return (
    <Modal title="Request to rent" onClose={onClose} wide>
      <form className="stack" onSubmit={submit}>
        <p className="muted">{homeName} · {formatMoney(monthlyRent, currency)} per month</p>
        <div className="reqform__explain">
          <b>RentEasy handles your request</b>
          <span>A team member will take it, ask you any questions here and keep you updated. You do not need to contact the owner.</span>
          <span>To hold a home for you, we may ask for an advance of {months} month{months === 1 ? "" : "s"} of rent ({formatMoney(monthlyRent * months, currency)}), which is refundable if the owner does not accept.</span>
        </div>
        {problem && (
          <Alert>
            {problem.text}
            {problem.needsProfile && <> <Link className="link" to="/account?tab=identity">Complete your profile</Link></>}
          </Alert>
        )}
        <div className="reqform__grid">
          <Field label="When would you like to move in?">{(id) => <input id={id} className="input" type="date" value={form.moveInDate} onChange={set("moveInDate")} />}</Field>
          <Field label="How long would you like to stay? (months)">{(id) => <input id={id} className="input" type="number" min={1} max={120} value={form.leaseMonths} onChange={set("leaseMonths")} />}</Field>
          <Field label="How many people will live there?">{(id) => <input id={id} className="input" type="number" min={1} max={30} value={form.occupants} onChange={set("occupants")} />}</Field>
          <Field label="Any pets?">
            {(id) => (
              <select id={id} className="select" value={form.hasPets} onChange={set("hasPets")}>
                <option value="">Prefer not to say</option>
                <option value="no">No pets</option>
                <option value="yes">Yes, I have pets</option>
              </select>
            )}
          </Field>
        </div>
        <Field label="What do you do for work or study?">{(id) => <input id={id} className="input" maxLength={160} placeholder="For example: nurse, call center agent, student" value={form.occupation} onChange={set("occupation")} />}</Field>
        <Field label="Message (optional)" hint="Anything else you would like us to know, or a question.">
          {(id) => <textarea id={id} className="textarea" maxLength={1000} value={form.message} onChange={set("message")} />}
        </Field>
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" disabled={send.isPending}>{send.isPending ? "Sending…" : "Send request"}</button>
        </div>
      </form>
    </Modal>
  );
}
