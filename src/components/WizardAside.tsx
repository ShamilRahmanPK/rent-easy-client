import "../styles/wizard-aside.css";
import { KindBadge } from "./KindPicker";
import { formatMoney } from "../lib/format";
import type { PropertyKind, RentMode } from "../lib/types";

export interface AsideChecks {
  kind: boolean;
  address: boolean;
  pin: boolean;
  unit: boolean;
  photos: boolean;
  id: boolean;
  doc: boolean;
}

export interface AsidePreview {
  title: string;
  place: string;
  photoUrl: string | null;
  rentFrom: number | null;
  countLabel: string | null;
  facts: string | null;
}

interface Props {
  step: number;
  reach: number;
  kind: PropertyKind;
  rentMode: RentMode;
  single: boolean;
  checks: AsideChecks;
  photoCount: number;
  preview: AsidePreview;
  currency: string;
  onGo: (step: number) => void;
}

function tipsFor(step: number, kind: PropertyKind, rentMode: RentMode): string[] {
  if (step === 1) {
    return [
      "Pick the kind carefully. A house or a flat is one listing, a whole building lists each unit on its own.",
      kind === "flat" ? "Use the building name renters know, like “Sunrise Tower”. It helps them find it." : "Give it a short, memorable name, like “Banilad Family House”.",
      "Add a landmark such as an MRT station or a mall. Renters search by what is nearby.",
      "Drop the pin right on the entrance. Renters only see the exact spot when they ask for the map.",
      ...(kind !== "building" && rentMode === "by_room" ? ["Renting room by room? You add each room or bedspace with its own rent in the next step."] : []),
    ];
  }
  if (step === 2) {
    return [
      ...(kind === "building" || rentMode === "by_room" ? ["Add every unit or room with its own rent. For many identical units, use “Add many units”."] : []),
      "Use 3 or more bright landscape photos. Start with the living area, then the bedroom, kitchen and bathroom.",
      "No people, watermarks or heavy filters. The first photo is your cover, so lead with the best one.",
    ];
  }
  if (step === 3) {
    return [
      "Your ID and ownership document are private. Only you and our admins can open them.",
      "Accepted proof: a title or tax declaration, a deed of sale, or an authorization letter if you rent it out for someone else.",
      "The name on the documents should match your account. If it differs, add a document that explains why.",
    ];
  }
  return [
    "An admin checks your details and documents. This is usually quick.",
    "You get an email and an in-app notice with the decision.",
    "Once approved, your listing goes live and renters can send you requests. You can edit it any time.",
  ];
}

export function WizardAside({ step, reach, kind, rentMode, single, checks, photoCount, preview, currency, onGo }: Props) {
  const unitWord = kind === "building" ? "unit" : rentMode === "by_room" ? "room" : "home";
  const items: Array<{ ok: boolean; done: string; todo: string; step: number }> = [
    { ok: checks.kind, done: "Kind of property chosen and saved", todo: "Choose what you are listing and save the first step", step: 1 },
    { ok: checks.address, done: "Address and city added", todo: "Add the address and the city", step: 1 },
    { ok: checks.pin, done: "Pin placed on the map", todo: "Drop a pin on the map so renters can find it", step: 1 },
    { ok: checks.unit, done: `At least one ${unitWord} with a rent`, todo: single ? "Add the rent and the size of the home" : `Add at least one ${unitWord} with its rent`, step: single ? 1 : 2 },
    { ok: checks.photos, done: `${photoCount} photos added`, todo: `Add 3 photos (${Math.min(photoCount, 3)} of 3)`, step: 2 },
    { ok: checks.id, done: "ID on file", todo: "Add your ID details and a copy of your ID", step: 3 },
    { ok: checks.doc, done: "Ownership document uploaded", todo: "Upload your proof of ownership", step: 3 },
  ];
  const doneCount = items.filter((item) => item.ok).length;
  const tips = tipsFor(step, kind, rentMode);

  return (
    <aside className="wiz-aside" aria-label="Listing helper">
      <section className="wiz-aside__block">
        <div className="wiz-aside__head">
          <h4>Your listing so far</h4>
          <span className="wiz-aside__hint">This is how renters will see it</span>
        </div>
        <article className="card wiz-aside__card">
          <div className="card__photo">
            {preview.photoUrl ? <img src={preview.photoUrl} alt="" /> : (
              <div className="wiz-aside__empty">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="1.6" /><path d="M21 16l-5-5-8 8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <span>Your photos will show here</span>
              </div>
            )}
          </div>
          <div className="card__body">
            <KindBadge kind={kind} rentMode={rentMode} />
            <h3 className="card__title wiz-aside__title">{preview.title}</h3>
            <div className="card__loc">{preview.place}</div>
            {(preview.facts || preview.countLabel) && <div className="card__facts">{[preview.countLabel, preview.facts].filter(Boolean).join(" · ")}</div>}
            <div className="wiz-aside__rent">
              {preview.rentFrom ? (
                <>
                  {!single && <small>From </small>}
                  <b>{formatMoney(preview.rentFrom, currency)}</b> <small>/ month</small>
                </>
              ) : (
                <span className="muted small">Rent shows here once you add it</span>
              )}
            </div>
          </div>
        </article>
      </section>

      <section className="wiz-aside__block">
        <div className="wiz-aside__head">
          <h4>Before you submit</h4>
          <span className="wiz-aside__count">{doneCount} of {items.length} done</span>
        </div>
        <div className="wiz-aside__bar" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={doneCount} aria-label="Checklist progress">
          <span style={{ width: `${(doneCount / items.length) * 100}%` }} />
        </div>
        <ul className="wiz-aside__list">
          {items.map((item) => {
            const reachable = item.step <= reach;
            const text = item.ok ? item.done : item.todo;
            return (
              <li key={item.todo} className={item.ok ? "is-done" : undefined}>
                <span className="wiz-aside__tick" aria-hidden="true">{item.ok ? "✓" : ""}</span>
                {!item.ok && reachable && item.step !== step ? (
                  <button type="button" className="wiz-aside__jump" onClick={() => onGo(item.step)}>{text}</button>
                ) : (
                  <span>{text}</span>
                )}
                <span className="sr-only">{item.ok ? " (done)" : " (to do)"}</span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="wiz-aside__block wiz-aside__block--tips">
        <h4>Tips for this step</h4>
        <ul className="wiz-aside__tips">
          {tips.map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
        <p className="wiz-aside__help"><b>Need help?</b> Stuck? Save as a draft and come back any time. Nothing is lost.</p>
      </section>
    </aside>
  );
}
