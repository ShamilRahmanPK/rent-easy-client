import type { FileItem, Page, PropertyKind } from "./types";

// A home somebody saved. It is smaller than a search result, and it stays in the list after the home is rented.
export interface SavedHome {
  id: string;
  savedAt: string;
  available: boolean;
  unitNumber: string;
  unitType: string;
  commercialUse: "retail" | "office" | "warehouse" | "other" | null;
  bedrooms: number;
  bathrooms: number;
  floorArea: number;
  monthlyRent: number;
  coverPhoto: FileItem | null;
  property: { id: string; name: string; kind: PropertyKind; city: string; province: string };
}
export type SavedHomesPage = Page<SavedHome> & { currency: string };

export interface SavedSearch {
  id: string;
  name: string;
  query: string;
  alerts: boolean;
  matches: number;
  createdAt: string;
}

export interface OwnerRequest {
  id: string;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled";
  message: string | null;
  createdAt: string;
  decidedAt: string | null;
  unit: { id: string; code: string; unitNumber: string; monthlyRent: number };
  property: { id: string; code: string; name: string };
  requester: { fullName: string; memberSince: string; verified: boolean };
}

export interface OwnerSummary {
  pendingRequests: number;
  openMaintenance: number;
  activeTenancies: number;
  byProperty: Record<string, { pendingRequests: number; totalRequests: number; openMaintenance: number }>;
}

// The filters a search keeps in the address. Page and sort are not part of a saved search.
export const SEARCH_FILTER_KEYS = ["q", "city", "minRent", "maxRent", "bedrooms", "bathrooms", "propertyType", "rentalType", "furnishing", "amenities"] as const;

export function searchQueryFrom(params: URLSearchParams): string {
  const keep = new URLSearchParams();
  for (const key of SEARCH_FILTER_KEYS) {
    const value = params.get(key);
    if (value) keep.set(key, value);
  }
  return keep.toString();
}

const TYPE_NAMES: Record<string, string> = { whole_home: "whole homes", flat: "flats", room: "rooms", bedspace: "bedspaces", commercial: "commercial spaces" };
const money = (value: string, currency: string) => `${currency} ${Number(value).toLocaleString("en-PH", { maximumFractionDigits: 0 })}`;

// A readable name for a search, like "Flats in Cebu City up to PHP 25,000".
export function suggestSearchName(query: string, currency = "PHP"): string {
  const params = new URLSearchParams(query);
  const types = (params.get("rentalType") ?? "").split(",").filter(Boolean).map((type) => TYPE_NAMES[type]).filter(Boolean);
  const kind = types.length > 0 ? types.join(" and ") : "Homes";
  const parts = [kind.charAt(0).toUpperCase() + kind.slice(1)];
  if (params.get("q")) parts.push(`matching “${params.get("q")}”`);
  if (params.get("city")) parts.push(`in ${params.get("city")}`);
  const min = params.get("minRent"), max = params.get("maxRent");
  if (min && max) parts.push(`${money(min, currency)} to ${money(max, currency)}`);
  else if (max) parts.push(`up to ${money(max, currency)}`);
  else if (min) parts.push(`from ${money(min, currency)}`);
  if (params.get("bedrooms")) parts.push(`${params.get("bedrooms")}+ bedrooms`);
  return parts.join(" ").slice(0, 120);
}

// How often a home is seen. Only counts: shown in a list, opened, and asked about.
export interface Counts { impressions: number; views: number; enquiries: number }
export interface CountPair { recent: Counts; allTime: Counts }
export interface OwnerStats {
  days: number;
  total: CountPair;
  byProperty: Record<string, CountPair>;
  byUnit: Record<string, CountPair>;
}
