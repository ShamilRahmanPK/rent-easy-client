import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { DocumentsPanel, PhotosPanel } from "../../components/FilesPanel";
import { KindPicker, RentModePicker } from "../../components/KindPicker";
import { useToast } from "../../components/Toast";
import { UnitsPanel } from "../../components/UnitsPanel";
import { WizardAside, type AsideChecks, type AsidePreview } from "../../components/WizardAside";
import { Alert, CheckGroup, Empty, Field, FileDrop, PageHeader, Spinner } from "../../components/ui";
import { AMENITIES, FURNISHING, KIND_LABEL, PROPERTY_TYPES, UNIT_FEATURES, UTILITIES, formatMoney, idTypeOptions, labelOf, propertyTypesFor, unitTypeLabel } from "../../lib/format";
import { COUNTRY, PLACE_GROUPS, findPlace } from "../../lib/places";
import { LazyMapPicker } from "../../components/MapLazy";
import { useCurrency } from "../../lib/currency";
import { usePageTitle } from "../../lib/hooks";
import type { Property, PropertyKind, RentMode } from "../../lib/types";

const OTHER_CITY = "__other";

// The second step changes with what is listed: a single home only needs photos, rooms and buildings also need their units.
const stepLabels = (kind: PropertyKind, rentMode: RentMode) => ["About your property", kind === "building" ? "Units and photos" : rentMode === "by_room" ? "Rooms and photos" : "Photos", "Verification", "Review and submit"];
const stepTitles = (kind: PropertyKind, rentMode: RentMode) => ["Tell us about your property", kind === "building" ? "Add your units and photos" : rentMode === "by_room" ? "Add your rooms and photos" : "Show it off with photos", "Verify who you are", "Review and submit"];

interface Form {
  kind: PropertyKind;
  rentMode: RentMode;
  propertyType: string;
  name: string;
  buildingName: string;
  city: string;
  otherCity: string;
  province: string;
  street: string;
  landmark: string;
  latitude: string;
  longitude: string;
  unitNumber: string;
  floor: string;
  bedrooms: string;
  bathrooms: string;
  floorArea: string;
  furnishing: string;
  description: string;
  monthlyRent: string;
  securityDeposit: string;
  availableFrom: string;
  minLeaseMonths: string;
  noticePeriodMonths: string;
  utilities: string;
  features: string[];
  amenities: string[];
  petsAllowed: boolean;
  smokingAllowed: boolean;
  yearBuilt: string;
  totalFloors: string;
  parkingSlots: string;
  associationDues: string;
  lotArea: string;
}

const blank: Form = {
  kind: "flat", rentMode: "whole", propertyType: "condominium", name: "", buildingName: "", city: "Makati", otherCity: "", province: "", street: "", landmark: "", latitude: "", longitude: "", unitNumber: "", floor: "",
  bedrooms: "1", bathrooms: "1", floorArea: "", furnishing: "Unfurnished", description: "", monthlyRent: "", securityDeposit: "", availableFrom: "", minLeaseMonths: "", noticePeriodMonths: "", utilities: "NotIncluded",
  features: [], amenities: [], petsAllowed: false, smokingAllowed: false, yearBuilt: "", totalFloors: "", parkingSlots: "", associationDues: "", lotArea: "",
};

const DEFAULT_TYPE: Record<PropertyKind, string> = { house: "house", flat: "condominium", building: "apartment_building" };

// A single home (a whole house or a whole flat) is saved together with the property; rooms and buildings add their units in step 2.
const isSingleHome = (form: Pick<Form, "kind" | "rentMode">) => form.kind !== "building" && form.rentMode === "whole";

function unitTypeFor(kind: PropertyKind, bedrooms: number) {
  if (kind === "house") return "house";
  return bedrooms === 0 ? "studio" : bedrooms === 1 ? "one_bedroom" : bedrooms === 2 ? "two_bedroom" : "three_bedroom";
}

// A flat is named after its building, so the home shows as "Smoke Tower, 12A". A flat rented by room keeps the flat number in its name.
const flatName = (form: Pick<Form, "buildingName" | "rentMode" | "unitNumber">) => (form.rentMode === "whole" ? form.buildingName.trim() : `${form.buildingName.trim()}, flat ${form.unitNumber.trim()}`);

function flatNumberFrom(property: Property) {
  if (property.rentMode === "whole") return property.units?.[0]?.unitNumber ?? "";
  const prefix = `${property.buildingName ?? ""}, flat `;
  return property.name.startsWith(prefix) ? property.name.slice(prefix.length) : "";
}

function formFrom(property: Property): Form {
  const unit = isSingleHome(property) ? property.units?.[0] : undefined;
  const known = findPlace(property.address.city);
  return {
    kind: property.kind, rentMode: property.rentMode, propertyType: property.propertyType, name: property.name, buildingName: property.buildingName ?? "",
    city: known ? property.address.city : OTHER_CITY, otherCity: known ? "" : property.address.city,
    province: property.address.province, street: property.address.street, landmark: property.address.landmark ?? "",
    latitude: property.location ? String(property.location.latitude) : "", longitude: property.location ? String(property.location.longitude) : "",
    unitNumber: property.kind === "flat" ? flatNumberFrom(property) : unit?.unitNumber ?? "", floor: unit?.floor != null ? String(unit.floor) : "",
    bedrooms: String(unit?.bedrooms ?? 1), bathrooms: String(unit?.bathrooms ?? 1), floorArea: unit ? String(unit.floorArea) : "",
    furnishing: unit?.furnishing ?? "Unfurnished", description: property.description ?? "", monthlyRent: unit ? String(unit.monthlyRent) : "",
    securityDeposit: unit?.securityDeposit != null ? String(unit.securityDeposit) : "", availableFrom: unit?.availableFrom ?? "",
    minLeaseMonths: unit?.minLeaseMonths != null ? String(unit.minLeaseMonths) : "", noticePeriodMonths: unit?.noticePeriodMonths != null ? String(unit.noticePeriodMonths) : "",
    utilities: unit?.utilities ?? "NotIncluded", features: unit?.features ?? [], amenities: property.amenities, petsAllowed: unit?.petsAllowed ?? false,
    smokingAllowed: unit?.smokingAllowed ?? false, yearBuilt: property.yearBuilt ? String(property.yearBuilt) : "", totalFloors: property.totalFloors ? String(property.totalFloors) : "",
    parkingSlots: property.parkingSlots != null ? String(property.parkingSlots) : "", associationDues: property.associationDues != null ? String(property.associationDues) : "",
    lotArea: property.lotArea != null ? String(property.lotArea) : "",
  };
}

const num = (value: string) => (value.trim() === "" ? null : Number(value));

function buildPayloads(form: Form) {
  const property = {
    name: form.kind === "flat" ? flatName(form) : form.name.trim(),
    kind: form.kind,
    rentMode: form.kind === "building" ? ("whole" as const) : form.rentMode,
    propertyType: form.propertyType,
    buildingName: form.kind === "flat" ? form.buildingName.trim() : null,
    associationDues: form.kind === "flat" ? num(form.associationDues) : null,
    lotArea: form.kind === "house" ? num(form.lotArea) : null,
    description: form.description.trim() || null,
    streetAddress: form.street.trim(),
    city: form.city === OTHER_CITY ? form.otherCity.trim() : form.city,
    province: form.city === OTHER_CITY ? form.province.trim() : findPlace(form.city)?.province ?? form.city,
    country: COUNTRY,
    landmark: form.landmark.trim() || null,
    latitude: num(form.latitude),
    longitude: num(form.longitude),
    yearBuilt: num(form.yearBuilt),
    totalFloors: num(form.totalFloors),
    parkingSlots: num(form.parkingSlots),
    amenities: form.amenities,
  };
  const bedrooms = Number(form.bedrooms);
  const unit = {
    unitNumber: form.unitNumber.trim() || (form.kind === "house" ? "House" : "1"),
    floor: form.kind === "flat" ? num(form.floor) : null,
    unitType: unitTypeFor(form.kind, bedrooms),
    bedrooms,
    bathrooms: Number(form.bathrooms),
    floorArea: Number(form.floorArea),
    furnishing: form.furnishing,
    monthlyRent: Number(form.monthlyRent),
    securityDeposit: num(form.securityDeposit),
    minLeaseMonths: num(form.minLeaseMonths),
    noticePeriodMonths: num(form.noticePeriodMonths),
    utilities: form.utilities,
    availableFrom: form.availableFrom || null,
    petsAllowed: form.petsAllowed,
    smokingAllowed: form.smokingAllowed,
    features: form.features,
  };
  return { property, unit };
}

function Stepper({ step, reach, labels, onGo }: { step: number; reach: number; labels: string[]; onGo: (step: number) => void }) {
  return (
    <ol className="steps" aria-label="Progress">
      {labels.map((label, index) => {
        const number = index + 1;
        const state = number === step ? "current" : number < step ? "done" : "todo";
        return (
          <li key={label} className={`steps__item steps__item--${state}`} aria-current={state === "current" ? "step" : undefined}>
            <button type="button" disabled={number > reach} onClick={() => onGo(number)}>
              <span className="steps__dot">{state === "done" ? "✓" : number}</span>
              <span className="steps__label">{label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export default function ListWizard() {
  usePageTitle("List your property");
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user, refresh: refreshUser } = useAuth();
  const currency = useCurrency();

  const step = Math.min(4, Math.max(1, Number(params.get("step")) || 1));
  const [form, setForm] = useState<Form>(blank);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [idType, setIdType] = useState(user?.idType ?? "");
  const [idNumber, setIdNumber] = useState(user?.idNumber ?? "");

  const query = useQuery({ queryKey: ["property", id], queryFn: () => api.get<Property>(`/properties/${id}`), enabled: !!id, retry: false });
  const property = query.data;

  // Fill the form once from the saved draft, so going back never loses what was typed.
  useEffect(() => {
    if (property && loadedFor !== property.id) {
      setForm(formFrom(property));
      setLoadedFor(property.id);
    }
  }, [property, loadedFor]);
  useEffect(() => {
    setIdType(user?.idType ?? "");
    setIdNumber(user?.idNumber ?? "");
  }, [user?.idType, user?.idNumber]);

  const go = (next: number, replaceId?: string) => navigate(`/list/${replaceId ?? id ?? ""}?step=${next}`.replace("/list/?", "/list?"), { replace: true });
  const refreshProperty = () => queryClient.invalidateQueries({ queryKey: ["property", id] });
  const set = (key: keyof Form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const save = useMutation({
    mutationFn: async () => {
      const { property: p, unit } = buildPayloads(form);
      const single = isSingleHome(form);
      if (!id) return api.post<Property>("/properties", single ? { ...p, unit } : p);
      await api.patch(`/properties/${id}`, p);
      if (single) {
        const first = property?.units?.[0];
        if (first) await api.patch(`/units/${first.id}`, unit);
        else await api.post(`/properties/${id}/units`, unit);
      }
      return { id } as Property;
    },
    onSuccess: (saved) => {
      setError("");
      queryClient.invalidateQueries({ queryKey: ["property", saved.id] });
      queryClient.invalidateQueries({ queryKey: ["properties"] });
      toast.success("Saved. You can come back to this draft any time.");
      go(2, saved.id);
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  const saveId = useMutation({
    mutationFn: () => api.patch("/users/me", { idType: idType || null, idNumber: idNumber.trim() || null }),
    onSuccess: async () => {
      await refreshUser();
      toast.success("ID details saved");
    },
    onError: toast.error,
  });
  const uploadId = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append("document", file);
      return api.post("/users/me/id-document", body);
    },
    onSuccess: async () => {
      await refreshUser();
      toast.success("ID document uploaded");
    },
    onError: toast.error,
  });
  const resend = useMutation({ mutationFn: () => api.post("/auth/resend-verification"), onSuccess: () => toast.success("Verification email sent. Check your inbox."), onError: toast.error });
  const submit = useMutation({
    mutationFn: () => api.post(`/properties/${id}/submit`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["properties"] });
      refreshProperty();
      setDone(true);
    },
    onError: (caught) => setError(errorMessage(caught)),
  });

  if (id && query.isLoading) return <Spinner />;
  if (id && (query.isError || !property)) return <div className="container page"><Empty title="We could not find this listing"><p>It may belong to someone else.</p><p style={{ marginTop: 14 }}><Link className="btn" to="/owner/properties">My properties</Link></p></Empty></div>;
  if (property && user && property.ownerId !== user.id) return <div className="container page"><Empty title="This listing belongs to someone else" /></div>;

  const photoCount = property?.photos.length ?? 0;
  const docCount = property?.documents?.length ?? 0;
  const idDone = Boolean(user?.idType && user?.idNumber && user?.idDocumentFileId);
  const verified = Boolean(user?.emailVerified);
  const submitted = !!property?.submittedAt && property.approvalStatus !== "Rejected";
  const chosenPlace = form.city === OTHER_CITY ? undefined : findPlace(form.city);
  const cityCenter = chosenPlace ? { latitude: chosenPlace.latitude, longitude: chosenPlace.longitude } : undefined;
  const cityValid = form.city === OTHER_CITY ? form.otherCity.trim() && form.province.trim() : form.city;
  const single = isSingleHome(form);
  const unitCount = property?.units?.length ?? 0;
  // The kind and the way a property is rented are locked once units exist, because the units depend on them.
  const kindLocked = unitCount > 0;
  const placeValid = form.kind === "flat" ? form.buildingName.trim() && form.unitNumber.trim() : form.name.trim();
  const homeValid = !single || (Number(form.floorArea) > 0 && Number(form.monthlyRent) > 0 && form.bathrooms !== "");
  const step1Valid = placeValid && form.street.trim() && cityValid && homeValid;
  const unitsReady = single ? unitCount >= 1 : unitCount >= 1;
  const labels = stepLabels(form.kind, form.rentMode);
  const titles = stepTitles(form.kind, form.rentMode);
  const reach = !id ? 1 : photoCount >= 3 && unitsReady ? (verified && idDone && docCount >= 1 ? 4 : 3) : 2;
  const typeOptions = PROPERTY_TYPES.filter((type) => propertyTypesFor(form.kind).includes(type.value));
  const chooseKind = (kind: PropertyKind) => setForm((current) => ({ ...current, kind, propertyType: DEFAULT_TYPE[kind], rentMode: kind === "building" ? "whole" : current.rentMode }));

  // Live data for the side panel: it follows what is typed, and what is saved once there is a draft.
  const cityName = form.city === OTHER_CITY ? form.otherCity.trim() : form.city;
  const provinceName = form.city === OTHER_CITY ? form.province.trim() : findPlace(form.city)?.province ?? "";
  const savedRents = (property?.units ?? []).map((item) => item.monthlyRent).filter((rent) => rent > 0);
  const typedRent = Number(form.monthlyRent) > 0 ? Number(form.monthlyRent) : null;
  const flatTitle = form.buildingName.trim() ? (form.unitNumber.trim() ? `${form.buildingName.trim()}, ${form.rentMode === "whole" ? "" : "flat "}${form.unitNumber.trim()}` : form.buildingName.trim()) : "";
  const previewBedrooms = Number(form.bedrooms);
  const asidePreview: AsidePreview = {
    title: (form.kind === "flat" ? flatTitle : form.name.trim()) || "Your listing's name",
    place: [cityName, provinceName && provinceName !== cityName ? provinceName : "", form.landmark.trim() ? `Near ${form.landmark.trim().replace(/^near\s+/i, "")}` : ""].filter(Boolean).join(" · ") || "Where it is",
    photoUrl: property?.photos[0]?.thumbUrl ?? property?.photos[0]?.url ?? null,
    rentFrom: single ? typedRent ?? savedRents[0] ?? null : savedRents.length > 0 ? Math.min(...savedRents) : null,
    countLabel: !single && unitCount > 0 ? `${unitCount} ${form.kind === "building" ? "unit" : "room"}${unitCount === 1 ? "" : "s"}` : null,
    facts: single ? `${previewBedrooms === 0 ? "Studio" : `${previewBedrooms} bd`} · ${form.bathrooms} ba${Number(form.floorArea) > 0 ? ` · ${form.floorArea} m²` : ""}` : null,
  };
  const asideChecks: AsideChecks = {
    kind: Boolean(property),
    address: Boolean(form.street.trim() && cityValid),
    pin: Boolean((form.latitude && form.longitude) || property?.location),
    unit: single ? Number(form.monthlyRent) > 0 : unitCount >= 1,
    photos: photoCount >= 3,
    id: idDone,
    doc: docCount >= 1,
  };

  if (done || submitted) {
    return (
      <div className="container page">
        <div className="authcard stack stack--lg" style={{ textAlign: "center", width: "min(520px,100%)" }}>
          <div className="success__mark" aria-hidden="true">✓</div>
          <div>
            <h1>{done ? "Your listing is submitted" : "Your listing is in review"}</h1>
            <p className="muted" style={{ marginTop: 8 }}>
              {property?.approvalStatus === "Approved" ? "It is approved and live." : "Our team will review it and let you know by email and in the app. This usually takes a short while."}
            </p>
          </div>
          <div className="row" style={{ justifyContent: "center" }}>
            <Link className="btn" to="/owner/properties">See my properties</Link>
            <Link className="btn btn--ghost" to="/list" onClick={() => setDone(false)}>List another</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container page wiz">
      <PageHeader eyebrow="List your property" title={property?.approvalStatus === "Rejected" && step === 1 ? "Update your listing" : titles[step - 1]} subtitle="Four short steps. Your progress is saved as a draft." />
      {property?.approvalStatus === "Rejected" && <div style={{ marginBottom: 16 }}><Alert><b>It needs a few changes.</b> {property.rejectionReason}</Alert></div>}
      <div className="wiz__layout">
      <div className="wiz__main stack stack--lg">
        <Stepper step={step} reach={reach} labels={labels} onGo={(next) => go(next)} />
        {error && <Alert>{error}</Alert>}

        {step === 1 && (
          <form className="stack stack--lg" onSubmit={(event) => { event.preventDefault(); setError(""); save.mutate(); }}>
            <section className="panel stack">
              <h3>What are you listing?</h3>
              <KindPicker value={form.kind} disabled={kindLocked} onChange={chooseKind} />
              {form.kind !== "building" && (
                <div className="stack stack--sm">
                  <span className="label">How will you rent it?</span>
                  <RentModePicker value={form.rentMode} disabled={kindLocked} onChange={(rentMode) => setForm((current) => ({ ...current, rentMode }))} />
                </div>
              )}
              {kindLocked && <p className="muted small">This is locked because {unitCount} {unitCount === 1 ? "unit is" : "units are"} already added. Remove them first to change it.</p>}
            </section>

            <section className="panel stack">
              <h3>Where is it?</h3>
              <div className="grid-2">
                {form.kind === "flat" ? (
                  <>
                    <Field label="Name of the building" hint="For example Sunrise Tower">
                      {(fid) => <input id={fid} className="input" required maxLength={100} value={form.buildingName} onChange={set("buildingName")} />}
                    </Field>
                    <Field label="Your flat or unit number">{(fid) => <input id={fid} className="input" required maxLength={30} placeholder="12A" value={form.unitNumber} onChange={set("unitNumber")} />}</Field>
                  </>
                ) : (
                  <Field label={form.kind === "house" ? "Name of the property" : "Name of the building"} hint={form.kind === "house" ? "For example Banilad Family House" : "For example Sunrise Apartments"}>
                    {(fid) => <input id={fid} className="input" required maxLength={120} value={form.name} onChange={set("name")} />}
                  </Field>
                )}
                <Field label={form.kind === "house" ? "Type of house" : form.kind === "flat" ? "Type of building" : "Type of building"}>
                  {(fid) => <select id={fid} className="select" value={form.propertyType} onChange={set("propertyType")}>{typeOptions.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select>}
                </Field>
                <Field label="City" hint={form.city !== OTHER_CITY ? `Province or region: ${findPlace(form.city)?.province ?? ""}` : undefined}>
                  {(fid) => (
                    <select id={fid} className="select" value={form.city} onChange={set("city")}>
                      {PLACE_GROUPS.map((group) => (
                        <optgroup key={group.label} label={group.label}>
                          {group.places.map((place) => <option key={place.city}>{place.city}</option>)}
                        </optgroup>
                      ))}
                      <option value={OTHER_CITY}>Other city or town…</option>
                    </select>
                  )}
                </Field>
                {form.city === OTHER_CITY && (
                  <>
                    <Field label="City or town">{(fid) => <input id={fid} className="input" required value={form.otherCity} onChange={set("otherCity")} />}</Field>
                    <Field label="Province">{(fid) => <input id={fid} className="input" required value={form.province} onChange={set("province")} />}</Field>
                  </>
                )}
                <Field label="Barangay and street">
                  {(fid) => <input id={fid} className="input" required placeholder="Brgy. Bel-Air, Jupiter Street" value={form.street} onChange={set("street")} />}
                </Field>
                <Field label="Near (optional)" hint="A landmark renters know, such as a metro station">
                  {(fid) => <input id={fid} className="input" maxLength={120} placeholder="MRT station or mall" value={form.landmark} onChange={set("landmark")} />}
                </Field>
              </div>
              <div className="stack stack--sm">
                <span className="label">Pin the spot on the map <span className="muted">(optional, but renters love it)</span></span>
                <LazyMapPicker
                  value={form.latitude && form.longitude ? { latitude: Number(form.latitude), longitude: Number(form.longitude) } : null}
                  center={cityCenter}
                  onChange={(point) => setForm((current) => ({ ...current, latitude: point ? String(point.latitude) : "", longitude: point ? String(point.longitude) : "" }))}
                />
              </div>
            </section>

            {single ? (
              <section className="panel stack">
                <h3>{form.kind === "house" ? "The house" : "The flat"}</h3>
                <div className="grid-3">
                  <Field label="Bedrooms">
                    {(fid) => <select id={fid} className="select" value={form.bedrooms} onChange={set("bedrooms")}>{[0, 1, 2, 3, 4, 5, 6].map((count) => <option key={count} value={count}>{count === 0 ? "Studio" : count}</option>)}</select>}
                  </Field>
                  <Field label="Bathrooms">
                    {(fid) => <select id={fid} className="select" value={form.bathrooms} onChange={set("bathrooms")}>{[1, 1.5, 2, 2.5, 3, 3.5, 4, 5].map((count) => <option key={count} value={count}>{count}</option>)}</select>}
                  </Field>
                  <Field label="Size (m²)">{(fid) => <input id={fid} className="input" type="number" min={1} step="0.01" required value={form.floorArea} onChange={set("floorArea")} />}</Field>
                  <Field label="Furnishing">
                    {(fid) => <select id={fid} className="select" value={form.furnishing} onChange={set("furnishing")}>{FURNISHING.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>}
                  </Field>
                  {form.kind === "house" && <Field label="Lot area (m², optional)">{(fid) => <input id={fid} className="input" type="number" min={0} step="0.01" value={form.lotArea} onChange={set("lotArea")} />}</Field>}
                  {form.kind === "flat" && <Field label="Floor (optional)">{(fid) => <input id={fid} className="input" inputMode="numeric" value={form.floor} onChange={set("floor")} />}</Field>}
                  {form.kind === "flat" && <Field label="Association dues per month (optional)">{(fid) => <input id={fid} className="input" type="number" min={0} step="0.01" value={form.associationDues} onChange={set("associationDues")} />}</Field>}
                </div>
                <Field label="Describe it" hint="What makes this home a good place to live? Views, light, nearby shops and transport.">
                  {(fid) => <textarea id={fid} className="textarea" maxLength={2000} value={form.description} onChange={set("description")} />}
                </Field>
              </section>
            ) : (
              <section className="panel stack">
                <h3>{form.kind === "building" ? "About the building" : "About the flat"}</h3>
                <div className="grid-3">
                  {form.kind === "building" && <Field label="Floors in the building">{(fid) => <input id={fid} className="input" inputMode="numeric" value={form.totalFloors} onChange={set("totalFloors")} />}</Field>}
                  {form.kind === "building" && <Field label="Year built">{(fid) => <input id={fid} className="input" inputMode="numeric" value={form.yearBuilt} onChange={set("yearBuilt")} />}</Field>}
                  {form.kind === "building" && <Field label="Parking slots">{(fid) => <input id={fid} className="input" inputMode="numeric" value={form.parkingSlots} onChange={set("parkingSlots")} />}</Field>}
                  {form.kind === "flat" && <Field label="Association dues per month (optional)">{(fid) => <input id={fid} className="input" type="number" min={0} step="0.01" value={form.associationDues} onChange={set("associationDues")} />}</Field>}
                  {form.kind === "house" && <Field label="Lot area (m², optional)">{(fid) => <input id={fid} className="input" type="number" min={0} step="0.01" value={form.lotArea} onChange={set("lotArea")} />}</Field>}
                </div>
                <Field label="Describe it" hint={form.kind === "building" ? "Tell renters about the building: security hours, a caretaker, nearby shops and transport. Rent and rooms are added in the next step." : "What makes this a good place to live? Rooms and rent are added in the next step."}>
                  {(fid) => <textarea id={fid} className="textarea" maxLength={2000} value={form.description} onChange={set("description")} />}
                </Field>
                {form.kind === "building" && <CheckGroup label="Building amenities" options={AMENITIES} value={form.amenities} onChange={(amenities) => setForm({ ...form, amenities })} />}
              </section>
            )}

            {single && (
              <section className="panel stack">
                <h3>Rent and terms</h3>
                <div className="grid-3">
                  <Field label={`Monthly rent (${currency})`}>{(fid) => <input id={fid} className="input" type="number" min={1} step="0.01" required value={form.monthlyRent} onChange={set("monthlyRent")} />}</Field>
                  <Field label={`Security deposit (${currency})`}>{(fid) => <input id={fid} className="input" type="number" min={0} step="0.01" value={form.securityDeposit} onChange={set("securityDeposit")} />}</Field>
                  <Field label="Available from" hint="Leave empty if ready to move in">{(fid) => <input id={fid} className="input" type="date" value={form.availableFrom} onChange={set("availableFrom")} />}</Field>
                  <Field label="Utilities">
                    {(fid) => <select id={fid} className="select" value={form.utilities} onChange={set("utilities")}>{UTILITIES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>}
                  </Field>
                  <Field label="Minimum stay (months)">{(fid) => <input id={fid} className="input" type="number" min={1} max={120} value={form.minLeaseMonths} onChange={set("minLeaseMonths")} />}</Field>
                  <Field label="Notice period (months)">{(fid) => <input id={fid} className="input" type="number" min={0} max={12} value={form.noticePeriodMonths} onChange={set("noticePeriodMonths")} />}</Field>
                </div>
              </section>
            )}

            {form.kind !== "building" && (
            <section className="panel stack">
              <div className="row row--between">
                <h3>More details <span className="muted small">(optional)</span></h3>
                <button type="button" className="link small" aria-expanded={more} onClick={() => setMore((value) => !value)}>{more ? "Hide" : "Add amenities and more"}</button>
              </div>
              {more && (
                <div className="stack">
                  {single && <CheckGroup label={form.kind === "house" ? "Inside the house" : "Inside the flat"} options={UNIT_FEATURES} value={form.features} onChange={(features) => setForm({ ...form, features })} />}
                  <CheckGroup label={form.kind === "house" ? "Around the house" : "Building amenities"} options={AMENITIES} value={form.amenities} onChange={(amenities) => setForm({ ...form, amenities })} />
                  {single && (
                    <div className="row" style={{ gap: 24 }}>
                      <label className="check"><input type="checkbox" checked={form.petsAllowed} onChange={(event) => setForm({ ...form, petsAllowed: event.target.checked })} /> Pets allowed</label>
                      <label className="check"><input type="checkbox" checked={form.smokingAllowed} onChange={(event) => setForm({ ...form, smokingAllowed: event.target.checked })} /> Smoking allowed</label>
                    </div>
                  )}
                  <div className="grid-3">
                    <Field label="Year built">{(fid) => <input id={fid} className="input" inputMode="numeric" value={form.yearBuilt} onChange={set("yearBuilt")} />}</Field>
                    <Field label={form.kind === "house" ? "Floors in the house" : "Floors in the building"}>{(fid) => <input id={fid} className="input" inputMode="numeric" value={form.totalFloors} onChange={set("totalFloors")} />}</Field>
                    <Field label="Parking slots">{(fid) => <input id={fid} className="input" inputMode="numeric" value={form.parkingSlots} onChange={set("parkingSlots")} />}</Field>
                  </div>
                </div>
              )}
            </section>
            )}

            <div className="row row--between wiz__footer">
              <Link className="link small" to="/owner/properties">Cancel</Link>
              <button type="submit" className="btn btn--lg" disabled={save.isPending || !step1Valid}>{save.isPending ? "Saving…" : "Save and continue"}</button>
            </div>
          </form>
        )}

        {step === 2 && id && property && (
          <div className="stack stack--lg">
            {!single && (
              <section className="panel stack">
                <div><h3>{property.kind === "building" ? "Your units" : "Your rooms"}</h3></div>
                <UnitsPanel property={property} onChanged={refreshProperty} />
              </section>
            )}
            <section className="panel stack">
              <div><h3>Add photos</h3><p className="muted">Add at least 3 clear photos. The first one is your cover photo, so start with the best.</p></div>
              <PhotosPanel photos={property.photos} uploadPath={`/properties/${id}/photos`} max={20} onChanged={refreshProperty} />
            </section>
            <div className="row row--between wiz__footer">
              <button type="button" className="btn btn--ghost" onClick={() => go(1)}>Back</button>
              <span className="row">
                {photoCount < 3 && <span className="muted small">{3 - photoCount} more photo{3 - photoCount === 1 ? "" : "s"} needed</span>}
                {photoCount >= 3 && !unitsReady && <span className="muted small">Add at least one {property.kind === "building" ? "unit" : "room"}</span>}
                <button type="button" className="btn btn--lg" disabled={photoCount < 3 || !unitsReady} onClick={() => go(3)}>Continue</button>
              </span>
            </div>
          </div>
        )}

        {step === 3 && id && property && (
          <div className="stack stack--lg">
            <section className="panel stack">
              <div><h3>Verify your email</h3><p className="muted">We send updates about your listing to your email.</p></div>
              {verified ? <Alert kind="ok">Your email address is verified.</Alert> : (
                <Alert kind="warn">
                  <div className="row row--between">
                    <span>Check your inbox for the verification link.</span>
                    <span className="row"><button type="button" className="link small" disabled={resend.isPending} onClick={() => resend.mutate()}>Resend email</button><button type="button" className="link small" onClick={() => refreshUser()}>I have verified</button></span>
                  </div>
                </Alert>
              )}
            </section>
            <section className="panel stack">
              <div><h3>Your identity</h3><p className="muted">We verify every owner. Only you and our admins can see this.</p></div>
              <div className="grid-2">
                <Field label="ID type">{(fid) => <select id={fid} className="select" value={idType} onChange={(event) => setIdType(event.target.value)}><option value="">Select…</option>{idTypeOptions(user?.idType).map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}</select>}</Field>
                <Field label="ID number">{(fid) => <input id={fid} className="input" value={idNumber} onChange={(event) => setIdNumber(event.target.value)} />}</Field>
              </div>
              <div><button type="button" className="btn btn--ghost btn--sm" disabled={saveId.isPending || !idType || idNumber.trim().length < 3} onClick={() => saveId.mutate()}>{saveId.isPending ? "Saving…" : "Save ID details"}</button></div>
              <FileDrop accept="application/pdf,image/jpeg,image/png" busy={uploadId.isPending} label={user?.idDocumentFileId ? "ID document on file. Click to replace it." : "Upload a copy of your ID (PDF, JPG or PNG, up to 10 MB)"} onFiles={(files) => uploadId.mutate(files[0])} />
            </section>
            <section className="panel stack">
              <div><h3>Proof of ownership</h3><p className="muted">Upload your title deed or a tenancy contract that lets you rent the home out. Private to you and our admins.</p></div>
              <DocumentsPanel documents={property.documents ?? []} uploadPath={`/properties/${id}/documents`} onChanged={refreshProperty} />
            </section>
            <div className="row row--between wiz__footer">
              <button type="button" className="btn btn--ghost" onClick={() => go(2)}>Back</button>
              <span className="row">
                {!(verified && idDone && docCount >= 1) && <span className="muted small">Complete the three items above to continue</span>}
                <button type="button" className="btn btn--lg" disabled={!(verified && idDone && docCount >= 1)} onClick={() => go(4)}>Continue</button>
              </span>
            </div>
          </div>
        )}

        {step === 4 && id && property && (
          <div className="stack stack--lg">
            <section className="panel">
              <div className="reviewcard">
                <div className="reviewcard__photo">{property.photos[0]?.thumbUrl ? <img src={property.photos[0].thumbUrl} alt="" /> : <div className="photo-fallback">No photo</div>}</div>
                <div className="stack stack--sm">
                  <span className="eyebrow eyebrow--brass">{property.address.city}{property.address.landmark ? ` · Near ${property.address.landmark.replace(/^near\s+/i, "")}` : ""}</span>
                  <h3>{property.name}{single && property.units?.[0] ? `, ${property.units[0].unitNumber}` : ""}</h3>
                  <p className="muted small">{KIND_LABEL[property.kind]}{property.kind === "flat" && property.buildingName ? ` · ${property.buildingName}` : ""}{property.kind !== "building" && property.rentMode === "by_room" ? " · rented room by room" : ""}</p>
                  {!single && unitCount > 0 && (
                    <>
                      <p className="muted">{unitCount} {property.kind === "building" ? "unit" : "room"}{unitCount === 1 ? "" : "s"}: {[...new Set(property.units!.map((item) => unitTypeLabel(item.unitType, item.commercialUse)))].slice(0, 3).join(", ")}</p>
                      <p className="price" style={{ textAlign: "left" }}><small>from</small> <b>{formatMoney(Math.min(...property.units!.map((item) => item.monthlyRent)), currency)}</b> <small>per month</small></p>
                    </>
                  )}
                  {single && property.units?.[0] && (
                    <>
                      <p className="muted">{property.units[0].bedrooms === 0 ? "Studio" : `${property.units[0].bedrooms} bd`} · {property.units[0].bathrooms} ba · {property.units[0].floorArea} m² · {labelOf(FURNISHING, property.units[0].furnishing)}</p>
                      <p className="price" style={{ textAlign: "left" }}><b>{formatMoney(property.units[0].monthlyRent, currency)}</b> <small>per month</small></p>
                    </>
                  )}
                  <button type="button" className="link small" style={{ alignSelf: "flex-start" }} onClick={() => go(1)}>Edit details</button>
                </div>
              </div>
            </section>
            <section className="panel stack">
              <h3>Before you submit</h3>
              <ul className="checklist">
                {[
                  [unitCount >= 1, single ? "Home details and rent" : `${unitCount} ${property.kind === "building" ? "unit" : "room"}${unitCount === 1 ? "" : "s"} with their rent`],
                  [photoCount >= 3, `${photoCount} photos`],
                  [verified, "Email verified"],
                  [idDone, "ID details and ID document"],
                  [docCount >= 1, "Proof of ownership"],
                ].map(([ok, label]) => (
                  <li key={String(label)}><span className={ok ? "ok" : "no"} aria-hidden="true">{ok ? "✓" : "✕"}</span><span>{String(label)}</span></li>
                ))}
              </ul>
              <p className="muted small">Our team reviews every listing. We will email you and notify you in the app as soon as there is a decision.</p>
            </section>
            <div className="row row--between wiz__footer">
              <button type="button" className="btn btn--ghost" onClick={() => go(3)}>Back</button>
              <button type="button" className="btn btn--lg" disabled={submit.isPending || photoCount < 3 || !verified || !idDone || docCount < 1 || !property.units?.[0]} onClick={() => { setError(""); submit.mutate(); }}>{submit.isPending ? "Submitting…" : "Submit for review"}</button>
            </div>
          </div>
        )}
        {(step > 1 && !id) && <Alert>Start with your home details first.</Alert>}
      </div>
      <WizardAside step={step} reach={reach} kind={form.kind} rentMode={form.rentMode} single={single} checks={asideChecks} photoCount={photoCount} preview={asidePreview} currency={currency} onGo={(next) => go(next)} />
      </div>
    </div>
  );
}
