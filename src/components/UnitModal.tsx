import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { api, errorMessage } from "../api/client";
import { allowedUnitTypes } from "../lib/format";
import type { PropertyKind, RentMode, Unit } from "../lib/types";
import { useToast } from "./Toast";
import { UnitFields, blankUnit, isUnitValid, unitPayload, unitValuesFrom, withUnitType, type UnitValues } from "./UnitFormFields";
import { Alert, Modal } from "./ui";

// What a new unit of this property starts as: a room for a room-by-room flat, the house itself for a house, and so on.
function startingValues(kind: PropertyKind | undefined, rentMode: RentMode | undefined): UnitValues {
  const types = allowedUnitTypes(kind, rentMode);
  const first = types.includes("one_bedroom") ? "one_bedroom" : types[0];
  return withUnitType(blankUnit, kind === "house" && rentMode !== "by_room" ? "house" : first);
}

// "kind" and "rentMode" (the property's) decide which kinds of unit are offered; leave them out to offer everything.
export function UnitModal({ propertyId, unit, kind, rentMode, onClose, onSaved }: { propertyId: string; unit?: Unit; kind?: PropertyKind; rentMode?: RentMode; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [values, setValues] = useState<UnitValues>(unit ? unitValuesFrom(unit) : startingValues(kind, rentMode));
  const [error, setError] = useState("");
  const types = allowedUnitTypes(kind, rentMode);
  // A unit saved earlier keeps its type in the list even if it would not be offered today.
  const offered = unit && !types.includes(unit.unitType) ? [...types, unit.unitType] : types;
  const roomByRoom = rentMode === "by_room";
  const noun = roomByRoom ? "room or bedspace" : "unit";

  const save = useMutation({
    mutationFn: () => {
      const body = unitPayload(values);
      return unit ? api.patch(`/units/${unit.id}`, body) : api.post(`/properties/${propertyId}/units`, body);
    },
    onSuccess: () => {
      toast.success(unit ? "Saved" : roomByRoom ? "Room added" : "Unit added");
      onSaved();
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    save.mutate();
  };

  return (
    <Modal title={unit ? `Edit ${unit.unitNumber}` : `Add a ${noun}`} onClose={onClose} wide>
      <form className="stack" onSubmit={submit}>
        {error && <Alert>{error}</Alert>}
        <UnitFields values={values} setValues={setValues} types={offered} />
        <div className="row row--end">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" disabled={save.isPending || !isUnitValid(values)}>{save.isPending ? "Saving…" : unit ? "Save" : `Add ${roomByRoom ? "room" : "unit"}`}</button>
        </div>
      </form>
    </Modal>
  );
}
