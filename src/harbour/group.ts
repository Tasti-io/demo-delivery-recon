// Vendored from github.com/Tasti-io/harbour-data by sync.mjs. Do not edit here:
// change it there, then run `node ../harbour-data/sync.mjs .` in this demo.
/**
 * Harbour & Co: the fictional group every Tasti demo runs on.
 *
 * Invented on purpose. Putting a real operator's name next to invented numbers on
 * a public page would be putting words in their mouth. Kept in one place so that a
 * visitor who opens two demos sees one business, not two unrelated toys: the
 * cheese on the invoice is the cheese on the pizza is the pizza on DoorDash.
 */

/** The group as a guest sees it on the venue page. */
export interface Group {
  readonly name: string;
  readonly tagline: string;
  readonly address: string;
  readonly phone: string;
  /** Opening hours as printed: [days, hours]. */
  readonly hours: readonly (readonly [days: string, hours: string])[];
}

export type SiteId = "harbour" | "lonsdale" | "oakridge" | "langley";

/** One room. */
export interface Site {
  readonly id: SiteId;
  readonly name: string;
  readonly format: string;
  /** Whether this room sells through the delivery apps. */
  readonly onApps: boolean;
}

export type SupplierId = "pacific" | "fraser" | "roasters" | "paper";
export type SupplierKind = "broadline" | "protein" | "coffee" | "packaging";

export interface Supplier {
  readonly id: SupplierId;
  readonly name: string;
  readonly kind: SupplierKind;
}

export const GROUP: Group = {
  name: "Harbour & Co",
  tagline: "Coffee, bread and a short menu. Four rooms around Vancouver.",
  address: "12 Mooring Lane, Vancouver",
  phone: "604 555 0148",
  hours: [
    ["Monday to Thursday", "7:00 to 17:00"],
    ["Friday", "7:00 to 21:00"],
    ["Saturday", "8:00 to 21:00"],
    ["Sunday", "8:00 to 16:00"],
  ],
};

/** The same four rooms as the morning sheet. Two of them sell through the apps. */
export const SITES: readonly Site[] = [
  { id: "harbour", name: "Harbour Street", format: "Flagship room, 92 seats", onApps: true },
  { id: "lonsdale", name: "Lonsdale", format: "Neighbourhood cafe, 40 seats", onApps: true },
  { id: "oakridge", name: "Oakridge food hall", format: "Counter, no seating", onApps: false },
  { id: "langley", name: "Langley", format: "Suburban room, 70 seats", onApps: false },
];

/** Invented suppliers, the same names the invoice demos use. */
export const SUPPLIERS: readonly Supplier[] = [
  { id: "pacific", name: "Pacific Foodservice", kind: "broadline" },
  { id: "fraser", name: "Fraser Valley Meats", kind: "protein" },
  { id: "roasters", name: "Harbour Coffee Roasters", kind: "coffee" },
  { id: "paper", name: "Lower Mainland Paper", kind: "packaging" },
];

const SITE_BY_ID = new Map(SITES.map((s) => [s.id, s]));
/** Look a room up by id; `null` if there is no such room. */
export const site = (id: string): Site | null => SITE_BY_ID.get(id as SiteId) ?? null;
