import "../styles/kinds.css";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api/client";
import { useCurrency } from "../lib/currency";
import { formatMoney, unitTypeLabel } from "../lib/format";
import type { Property, Unit } from "../lib/types";
import { BulkUnitsModal } from "./BulkUnitsModal";
import { NumberTrio, useOwnerStats } from "./ListingNumbers";
import { useToast } from "./Toast";
import { UnitModal } from "./UnitModal";
import { ConfirmModal, Empty } from "./ui";

// The rooms of a flat or house rented room by room, or the units of a whole building: list, add one, add many, edit, remove.
export function UnitsPanel({ property, onChanged }: { property: Property; onChanged: () => void }) {
  const toast = useToast();
  const currency = useCurrency();
  const [editing, setEditing] = useState<{ unit?: Unit } | null>(null);
  const [bulk, setBulk] = useState(false);
  const [removing, setRemoving] = useState<Unit | null>(null);
  const units = property.units ?? [];
  const stats = useOwnerStats();
  const roomByRoom = property.rentMode === "by_room";
  const noun = roomByRoom ? "room" : "unit";

  const remove = useMutation({
    mutationFn: (unit: Unit) => api.delete(`/units/${unit.id}`),
    onSuccess: () => {
      toast.success("Removed");
      setRemoving(null);
      onChanged();
    },
    onError: (caught) => {
      setRemoving(null);
      toast.error(caught);
    },
  });

  return (
    <div className="stack">
      <div className="row row--between">
        <p className="muted">
          {roomByRoom ? "Each room or bedspace has its own rent and tenant. Add them one by one." : "Every unit has its own rent and tenant. Add one at a time, or a whole block of floors at once."}
        </p>
        <span className="row">
          {property.kind === "building" && <button type="button" className="btn btn--ghost" onClick={() => setBulk(true)}>Add many units</button>}
          <button type="button" className="btn" onClick={() => setEditing({})}>{roomByRoom ? "Add a room" : "Add a unit"}</button>
        </span>
      </div>

      {units.length === 0 ? (
        <Empty title={`No ${noun}s yet`}><p>Add at least one {noun} with its rent so it can be rented.</p></Empty>
      ) : (
        <div className="unitlist">
          {units.map((unit) => (
            <div key={unit.id} className="unitlist__row">
              <span><b>{unit.unitNumber}</b><br /><span className="muted small">{unitTypeLabel(unit.unitType, unit.commercialUse)}{unit.floor !== null ? ` · floor ${unit.floor}` : ""}</span>{stats.data?.byUnit[unit.id] && <><br /><NumberTrio counts={stats.data.byUnit[unit.id].recent} label="30 days" /></>}</span>
              <span className="nowrap">{formatMoney(unit.monthlyRent, currency)} <span className="muted small">/ month</span></span>
              <button type="button" className="link small" onClick={() => setEditing({ unit })}>Edit</button>
              <button type="button" className="link link--danger small" onClick={() => setRemoving(unit)}>Remove</button>
            </div>
          ))}
        </div>
      )}
      {units.length > 0 && <p className="muted small">{units.length} {noun}{units.length === 1 ? "" : "s"} listed.</p>}

      {editing && <UnitModal propertyId={property.id} unit={editing.unit} kind={property.kind} rentMode={property.rentMode} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChanged(); }} />}
      {bulk && <BulkUnitsModal propertyId={property.id} onClose={() => setBulk(false)} onSaved={() => { setBulk(false); onChanged(); }} />}
      {removing && (
        <ConfirmModal title={`Remove this ${noun}?`} danger confirmLabel="Remove" busy={remove.isPending} message={<p><b>{removing.unitNumber}</b> and its photos will be removed. A {noun} that has had a tenant cannot be removed.</p>} onConfirm={() => remove.mutate(removing)} onClose={() => setRemoving(null)} />
      )}
    </div>
  );
}
