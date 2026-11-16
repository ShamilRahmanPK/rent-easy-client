import type { Dispatch, SetStateAction } from "react";
import { useCurrency } from "../lib/currency";
import { COMMERCIAL_USES, FURNISHING, UNIT_FEATURES, UNIT_TYPES, UTILITIES, showsBathrooms, showsBedrooms } from "../lib/format";
import type { Unit } from "../lib/types";
import { CheckGroup, Field } from "./ui";

// The fields of one rentable unit (a flat, a room, a bedspace, a shop ...), shared by the unit dialog and the "add many units" dialog.
export interface UnitValues {
  unitNumber: string;
  floor: string;
  unitType: string;
  commercialUse: string;
  bedrooms: string;
  bathrooms: string;
  floorArea: string;
  furnishing: string;
  monthlyRent: string;
  securityDeposit: string;
  minLeaseMonths: string;
  noticePeriodMonths: string;
  utilities: string;
  availableFrom: string;
  petsAllowed: boolean;
  smokingAllowed: boolean;
  features: string[];
  description: string;
}

export const blankUnit: UnitValues = {
  unitNumber: "",
  floor: "",
  unitType: "one_bedroom",
  commercialUse: "retail",
  bedrooms: "1",
  bathrooms: "1",
  floorArea: "",
  furnishing: "Unfurnished",
  monthlyRent: "",
  securityDeposit: "",
  minLeaseMonths: "",
  noticePeriodMonths: "",
  utilities: "NotIncluded",
  availableFrom: "",
  petsAllowed: false,
  smokingAllowed: false,
  features: [],
  description: "",
};

export const unitValuesFrom = (unit: Unit): UnitValues => ({
  unitNumber: unit.unitNumber,
  floor: unit.floor !== null ? String(unit.floor) : "",
  unitType: unit.unitType,
  commercialUse: unit.commercialUse ?? "retail",
  bedrooms: String(unit.bedrooms),
  bathrooms: String(unit.bathrooms),
  floorArea: String(unit.floorArea),
  furnishing: unit.furnishing,
  monthlyRent: String(unit.monthlyRent),
  securityDeposit: unit.securityDeposit !== null ? String(unit.securityDeposit) : "",
  minLeaseMonths: unit.minLeaseMonths !== null ? String(unit.minLeaseMonths) : "",
  noticePeriodMonths: unit.noticePeriodMonths !== null ? String(unit.noticePeriodMonths) : "",
  utilities: unit.utilities,
  availableFrom: unit.availableFrom ?? "",
  petsAllowed: unit.petsAllowed,
  smokingAllowed: unit.smokingAllowed,
  features: unit.features,
  description: unit.description ?? "",
});

// Bedrooms follow the type, so a room or a shop never asks "how many bedrooms".
const BEDROOMS_FOR_TYPE: Record<string, string> = { studio: "0", one_bedroom: "1", two_bedroom: "2", three_bedroom: "3", room: "1", bedspace: "0", commercial: "0" };
export function withUnitType(values: UnitValues, unitType: string): UnitValues {
  const bedrooms = BEDROOMS_FOR_TYPE[unitType] ?? (values.bedrooms === "0" || values.bedrooms === "" ? "3" : values.bedrooms);
  return { ...values, unitType, bedrooms, bathrooms: showsBathrooms(unitType) ? values.bathrooms : "1" };
}

const num = (value: string) => (value.trim() === "" ? null : Number(value));

// What the API takes. The unit number and floor are left out for the "many units" template.
export function unitPayload(values: UnitValues) {
  return {
    unitNumber: values.unitNumber.trim(),
    floor: num(values.floor),
    unitType: values.unitType,
    commercialUse: values.unitType === "commercial" ? values.commercialUse : null,
    bedrooms: showsBedrooms(values.unitType) ? Number(values.bedrooms) : Number(BEDROOMS_FOR_TYPE[values.unitType] ?? 0),
    bathrooms: showsBathrooms(values.unitType) ? Number(values.bathrooms) : 1,
    floorArea: Number(values.floorArea),
    furnishing: values.furnishing,
    monthlyRent: Number(values.monthlyRent),
    securityDeposit: num(values.securityDeposit),
    minLeaseMonths: num(values.minLeaseMonths),
    noticePeriodMonths: num(values.noticePeriodMonths),
    utilities: values.utilities,
    availableFrom: values.availableFrom || null,
    petsAllowed: values.petsAllowed,
    smokingAllowed: values.smokingAllowed,
    features: values.features,
    description: values.description.trim() || null,
  };
}

export function isUnitValid(values: UnitValues, { needsNumber = true }: { needsNumber?: boolean } = {}): boolean {
  if (needsNumber && !values.unitNumber.trim()) return false;
  if (!(Number(values.floorArea) > 0) || !(Number(values.monthlyRent) > 0)) return false;
  if (showsBedrooms(values.unitType) && values.bedrooms === "") return false;
  if (showsBathrooms(values.unitType) && values.bathrooms === "") return false;
  return true;
}

export const unitAreaLabel = (unitType: string) => (unitType === "bedspace" ? "Space (m²)" : "Floor area (m²)");

export function UnitFields({ values, setValues, types, withNumber = true }: { values: UnitValues; setValues: Dispatch<SetStateAction<UnitValues>>; types: string[]; withNumber?: boolean }) {
  const currency = useCurrency();
  const set = (key: keyof UnitValues) => (event: { target: { value: string } }) => setValues((current) => ({ ...current, [key]: event.target.value }));
  const typeOptions = UNIT_TYPES.filter((type) => types.includes(type.value));
  const numberLabel = values.unitType === "room" ? "Room name or number" : values.unitType === "bedspace" ? "Bed name or number" : values.unitType === "commercial" ? "Space number or name" : "Unit number or name";

  return (
    <>
      <div className="grid-3">
        {withNumber && <Field label={numberLabel}>{(id) => <input id={id} className="input" required maxLength={30} placeholder="12A" value={values.unitNumber} onChange={set("unitNumber")} />}</Field>}
        <Field label="What is it?">
          {(id) => <select id={id} className="select" value={values.unitType} onChange={(event) => setValues((current) => withUnitType(current, event.target.value))}>{typeOptions.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select>}
        </Field>
        {values.unitType === "commercial" && (
          <Field label="Used for">
            {(id) => <select id={id} className="select" value={values.commercialUse} onChange={set("commercialUse")}>{COMMERCIAL_USES.map((use) => <option key={use.value} value={use.value}>{use.label}</option>)}</select>}
          </Field>
        )}
        {withNumber && <Field label="Floor (optional)">{(id) => <input id={id} className="input" inputMode="numeric" value={values.floor} onChange={set("floor")} />}</Field>}
        {showsBedrooms(values.unitType) && (
          <Field label="Bedrooms" hint="0 for a studio">{(id) => <input id={id} className="input" type="number" min={0} max={20} step={1} required value={values.bedrooms} onChange={set("bedrooms")} />}</Field>
        )}
        {showsBathrooms(values.unitType) && (
          <Field label={values.unitType === "room" ? "Bathrooms (private or shared)" : "Bathrooms"} hint="Steps of 0.5, for example 1.5">{(id) => <input id={id} className="input" type="number" min={0} max={20} step={0.5} required value={values.bathrooms} onChange={set("bathrooms")} />}</Field>
        )}
        <Field label={unitAreaLabel(values.unitType)}>{(id) => <input id={id} className="input" type="number" min={1} step="0.01" required value={values.floorArea} onChange={set("floorArea")} />}</Field>
        <Field label="Furnishing">
          {(id) => <select id={id} className="select" value={values.furnishing} onChange={set("furnishing")}>{FURNISHING.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>}
        </Field>
        <Field label={`Monthly rent (${currency})`}>{(id) => <input id={id} className="input" type="number" min={1} step="0.01" required value={values.monthlyRent} onChange={set("monthlyRent")} />}</Field>
        <Field label={`Security deposit (${currency})`}>{(id) => <input id={id} className="input" type="number" min={0} step="0.01" value={values.securityDeposit} onChange={set("securityDeposit")} />}</Field>
        <Field label="Minimum lease (months)">{(id) => <input id={id} className="input" type="number" min={1} max={120} value={values.minLeaseMonths} onChange={set("minLeaseMonths")} />}</Field>
        <Field label="Notice period (months)">{(id) => <input id={id} className="input" type="number" min={0} max={12} value={values.noticePeriodMonths} onChange={set("noticePeriodMonths")} />}</Field>
        <Field label="Utilities">
          {(id) => <select id={id} className="select" value={values.utilities} onChange={set("utilities")}>{UTILITIES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>}
        </Field>
        <Field label="Available from">{(id) => <input id={id} className="input" type="date" value={values.availableFrom} onChange={set("availableFrom")} />}</Field>
      </div>
      <div className="row" style={{ gap: 24 }}>
        <label className="check"><input type="checkbox" checked={values.petsAllowed} onChange={(event) => setValues((current) => ({ ...current, petsAllowed: event.target.checked }))} /> Pets allowed</label>
        <label className="check"><input type="checkbox" checked={values.smokingAllowed} onChange={(event) => setValues((current) => ({ ...current, smokingAllowed: event.target.checked }))} /> Smoking allowed</label>
      </div>
      <CheckGroup label="Features" options={UNIT_FEATURES} value={values.features} onChange={(features) => setValues((current) => ({ ...current, features }))} />
      <Field label="Description (optional)">{(id) => <textarea id={id} className="textarea" maxLength={2000} value={values.description} onChange={set("description")} />}</Field>
    </>
  );
}
