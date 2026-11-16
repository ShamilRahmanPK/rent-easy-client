import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import type { Unit } from "../lib/types";
import { useToast } from "./Toast";
import { UnitFields, blankUnit, isUnitValid, unitPayload, withUnitType, type UnitValues } from "./UnitFormFields";
import { Alert, Field, Modal } from "./ui";
import { allowedUnitTypes } from "../lib/format";

const MAX_UNITS = 300;

// Same numbering as the server: floor then position, so floor 3 with 4 units is 301 to 304 (G01 for the ground floor, B101 for a basement).
export function bulkUnitNumber(prefix: string, floor: number, position: number): string {
  const level = floor === 0 ? "G" : floor < 0 ? `B${Math.abs(floor)}` : String(floor);
  return `${prefix}${level}${String(position).padStart(2, "0")}`;
}

// Adds many units to a whole building at once: every floor from..to gets the same number of units, all sharing one template.
export function BulkUnitsModal({ propertyId, onClose, onSaved }: { propertyId: string; onClose: () => void; onSaved: (created: Unit[]) => void }) {
  const toast = useToast();
  const [range, setRange] = useState({ fromFloor: "1", toFloor: "3", perFloor: "4", prefix: "" });
  const [template, setTemplate] = useState<UnitValues>(withUnitType(blankUnit, "studio"));
  const [error, setError] = useState("");

  const from = Number(range.fromFloor);
  const to = Number(range.toFloor);
  const per = Number(range.perFloor);
  const rangeOk = Number.isInteger(from) && Number.isInteger(to) && Number.isInteger(per) && range.fromFloor !== "" && range.toFloor !== "" && to >= from && per >= 1 && per <= 50 && from >= -5 && to <= 200;
  const total = rangeOk ? (to - from + 1) * per : 0;
  const tooMany = total > MAX_UNITS;
  const first = rangeOk ? bulkUnitNumber(range.prefix.trim(), from, 1) : "";
  const last = rangeOk ? bulkUnitNumber(range.prefix.trim(), to, per) : "";

  const save = useMutation({
    mutationFn: () => {
      // The numbers and floors come from the range; the rest of the template is shared by every unit.
      const { unitNumber: _number, floor: _floor, ...shared } = unitPayload(template);
      return api.post<Unit[]>(`/properties/${propertyId}/units/bulk`, { fromFloor: from, toFloor: to, perFloor: per, prefix: range.prefix.trim() || undefined, template: shared });
    },
    onSuccess: (created) => {
      toast.success(`${created.length} units added`);
      onSaved(created);
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    save.mutate();
  };
  const setRangeField = (key: keyof typeof range) => (event: { target: { value: string } }) => setRange((current) => ({ ...current, [key]: event.target.value }));

  return (
    <Modal title="Add many units" onClose={onClose} wide>
      <form className="stack" onSubmit={submit}>
        {error && <Alert>{error}</Alert>}
        <p className="muted">Fill the floors in one go. Every unit gets the details below, and you can edit any of them later, for example to change the rent of a corner unit.</p>
        <div className="grid-4">
          <Field label="From floor" hint="0 is the ground floor">{(id) => <input id={id} className="input" type="number" min={-5} max={200} step={1} required value={range.fromFloor} onChange={setRangeField("fromFloor")} />}</Field>
          <Field label="To floor">{(id) => <input id={id} className="input" type="number" min={-5} max={200} step={1} required value={range.toFloor} onChange={setRangeField("toFloor")} />}</Field>
          <Field label="Units on each floor">{(id) => <input id={id} className="input" type="number" min={1} max={50} step={1} required value={range.perFloor} onChange={setRangeField("perFloor")} />}</Field>
          <Field label="Prefix (optional)" hint="For example A- for Tower A">{(id) => <input id={id} className="input" maxLength={10} value={range.prefix} onChange={setRangeField("prefix")} />}</Field>
        </div>
        {rangeOk && !tooMany && <p className="small"><b>{total} unit{total === 1 ? "" : "s"}</b> will be added: {first}{total > 1 ? ` … ${last}` : ""}</p>}
        {rangeOk && tooMany && <Alert>That is {total} units. At most {MAX_UNITS} can be added at once, so add the building in parts.</Alert>}
        {!rangeOk && <p className="small muted">The last floor must not be below the first floor.</p>}

        <h3>Details shared by every unit</h3>
        <UnitFields values={template} setValues={setTemplate} types={allowedUnitTypes("building", "whole")} withNumber={false} />
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" disabled={save.isPending || !rangeOk || tooMany || !isUnitValid(template, { needsNumber: false })}>{save.isPending ? "Adding…" : `Add ${total || ""} units`}</button>
        </div>
      </form>
    </Modal>
  );
}
