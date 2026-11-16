import "../styles/kinds.css";
import type { ReactNode } from "react";
import { KIND_LABEL, KIND_SHORT, RENT_MODE_LABEL } from "../lib/format";
import type { PropertyKind, RentMode } from "../lib/types";

const icon = (path: ReactNode) => <svg className="kindcard__icon" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>;

const KINDS: { value: PropertyKind; title: string; text: string; example: string; art: ReactNode }[] = [
  { value: "house", title: "A house", text: "A whole house or townhouse, with its own entrance.", example: "Family home, townhouse, bungalow", art: icon(<><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>) },
  { value: "flat", title: "A flat", text: "One flat or condo unit inside a building you do not own entirely.", example: "Condo unit, apartment, studio", art: icon(<><rect x="5" y="3" width="14" height="18" rx="1" /><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2" /></>) },
  { value: "building", title: "A whole building", text: "A building you own, with many units to rent out.", example: "Apartments, dorm, boarding house, commercial", art: icon(<><path d="M3 21h18" /><rect x="4" y="8" width="7" height="13" /><rect x="13" y="3" width="7" height="18" /><path d="M7 12h1M7 16h1M16 7h1M16 11h1M16 15h1" /></>) },
];

const MODES: { value: RentMode; title: string; text: string }[] = [
  { value: "whole", title: "Rent the whole place", text: "One tenant or family takes all of it." },
  { value: "by_room", title: "Rent room by room", text: "Each room or bedspace has its own rent and tenant." },
];

// What is being listed. Locked once the property has units, because the units depend on it.
export function KindPicker({ value, onChange, disabled }: { value: PropertyKind; onChange: (kind: PropertyKind) => void; disabled?: boolean }) {
  return (
    <div className="kindgrid" role="radiogroup" aria-label="What are you listing?">
      {KINDS.map((kind) => (
        <label key={kind.value} className={`kindcard${value === kind.value ? " kindcard--on" : ""}${disabled && value !== kind.value ? " kindcard--off" : ""}`}>
          <input type="radio" name="kind" value={kind.value} checked={value === kind.value} disabled={disabled} onChange={() => onChange(kind.value)} />
          {kind.art}
          <span className="kindcard__title">{kind.title}</span>
          <span className="kindcard__text">{kind.text}</span>
          <span className="kindcard__eg">{kind.example}</span>
        </label>
      ))}
    </div>
  );
}

// Houses and flats are rented either as one piece or room by room.
export function RentModePicker({ value, onChange, disabled }: { value: RentMode; onChange: (mode: RentMode) => void; disabled?: boolean }) {
  return (
    <div className="kindgrid kindgrid--2" role="radiogroup" aria-label="How will you rent it?">
      {MODES.map((mode) => (
        <label key={mode.value} className={`kindcard${value === mode.value ? " kindcard--on" : ""}${disabled && value !== mode.value ? " kindcard--off" : ""}`}>
          <input type="radio" name="rentMode" value={mode.value} checked={value === mode.value} disabled={disabled} onChange={() => onChange(mode.value)} />
          <span className="kindcard__title">{mode.title}</span>
          <span className="kindcard__text">{mode.text}</span>
        </label>
      ))}
    </div>
  );
}

// A small label for lists and headers: "House", "Flat · Smoke Tower", "Whole building", with "room by room" where it applies.
export function KindBadge({ kind, rentMode, buildingName }: { kind: PropertyKind; rentMode: RentMode; buildingName?: string | null }) {
  return (
    <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
      <span className="tag tag--brand" title={KIND_LABEL[kind]}>{KIND_SHORT[kind]}</span>
      {kind === "flat" && buildingName && <span className="muted small">{buildingName}</span>}
      {rentMode === "by_room" && <span className="tag" title={RENT_MODE_LABEL.by_room}>Room by room</span>}
    </span>
  );
}
