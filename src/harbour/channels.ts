// Vendored from github.com/Tasti-io/harbour-data by sync.mjs. Do not edit here:
// change it there, then run `node ../harbour-data/sync.mjs .` in this demo.
/**
 * Where Harbour & Co sells, what each channel takes, and what the menu currently
 * looks like on each one.
 *
 * Commission rates are Harbour & Co's agreements as stated for these demos, the
 * same ones the delivery reconciliation uses. They describe a fictional operator,
 * not what any app charges anyone.
 *
 * The app price policy is Harbour's own rule: app prices sit 15% above the till,
 * rounded up to the next .49 or .99, to carry the commission. Plenty of groups run
 * a rule like it. Almost none of them can tell you whether every item on every app
 * still follows it, which is what the listings below are for.
 */
import { MENU, type MenuItem, type MenuItemId } from "./menu.js";
import { type Cents, cents, type Rate } from "./types.js";

export type ChannelId = "square" | "doordash" | "ubereats" | "skip" | "website";
/** The delivery apps, the channels the app price policy applies to. */
export type AppChannelId = "doordash" | "ubereats" | "skip";
/** `pos` is the till, `app` a delivery marketplace, `display` a menu that only shows prices. */
export type ChannelKind = "pos" | "app" | "display";

export interface Channel {
  readonly id: ChannelId;
  readonly label: string;
  readonly kind: ChannelKind;
  /** What the channel keeps of each sale: card fees on the till, commission on the apps. */
  readonly feeRate: Rate;
  readonly feeLabel: string;
  readonly takesOrders: boolean;
}

/** Harbour & Co's own rule for prices off the till. */
export interface PricingRule {
  /** App price is the till price times (1 + appMarkup), before rounding. */
  readonly appMarkup: Rate;
  /** Allowed cent endings for an app price; always rounded up to the next one. */
  readonly appEndings: readonly number[];
  /** Till prices move in steps of this many cents. */
  readonly posStepCents: Cents;
  /** The channel whose price the website shows. */
  readonly websiteFollows: ChannelId;
}

/** Whether a person has confirmed that a channel's item is the till item it claims to be. */
export type MappingState = "confirmed" | "suggested";

/** One item as it currently appears on one channel. */
export interface Listing {
  /** The channel's own id for the item. */
  readonly externalId: string;
  /** The name the channel shows, which may differ from the till. */
  readonly name: string;
  readonly itemId: MenuItemId;
  readonly mapping: MappingState;
  readonly cents: Cents;
}

export type Listings = Record<ChannelId, Listing[]>;

// biome-ignore format: one channel per line reads as a table
export const CHANNELS: readonly Channel[] = [
  { id: "square", label: "Square POS", kind: "pos", feeRate: 0.025, feeLabel: "card fees", takesOrders: true },
  { id: "doordash", label: "DoorDash", kind: "app", feeRate: 0.25, feeLabel: "commission", takesOrders: true },
  { id: "ubereats", label: "Uber Eats", kind: "app", feeRate: 0.3, feeLabel: "commission", takesOrders: true },
  { id: "skip", label: "SkipTheDishes", kind: "app", feeRate: 0.2, feeLabel: "commission", takesOrders: true },
  { id: "website", label: "Website menu", kind: "display", feeRate: 0, feeLabel: "", takesOrders: false },
];

export const POLICY: PricingRule = {
  appMarkup: 0.15,
  // App prices end in .49 or .99, always rounded up so the markup is never short.
  appEndings: [49, 99],
  // Till prices move in quarters.
  posStepCents: cents(25),
  // The website shows the till price.
  websiteFollows: "square",
};

/**
 * Share of each item's weekly serves by channel, for items on the apps. Used only
 * for "if volume holds" arithmetic, and labelled as that on every page.
 */
export const CHANNEL_SHARE: Readonly<Record<"square" | AppChannelId, Rate>> = {
  square: 0.72,
  doordash: 0.14,
  ubereats: 0.1,
  skip: 0.04,
};

/** Which apps carry which categories. Coffee travels badly on Skip; bread stays home. */
const ON_APPS: Record<AppChannelId, (m: MenuItem) => boolean> = {
  doordash: (m) => !m.roomOnly && m.id !== "americano",
  ubereats: (m) => !m.roomOnly && m.id !== "americano",
  skip: (m) => !m.roomOnly && m.category !== "Coffee",
};

/** The names each channel shows, where they differ from the till. */
const NAMES: Partial<Record<ChannelId, Partial<Record<MenuItemId, string>>>> = {
  doordash: { "chicken-bowl": "Chkn Rice Bowl", "prosciutto-pizza": "Prosciutto & Arugula Pizza" },
  ubereats: { "half-chicken": "Half Chicken Plate", "pain-au-chocolat": "Pain Choc", "oat-latte": "Oat Milk Latte" },
  skip: { "avocado-toast": "Avo Toast (V)", burger: "The Harbour Burger" },
};

/**
 * Mappings a person has not confirmed yet. On a real account a model proposes each
 * one once, at setup, from the two names; a person confirms it once, and from then
 * on the match is a lookup that cannot drift between runs. Here they are prepared.
 */
const SUGGESTED: Partial<Record<ChannelId, readonly MenuItemId[]>> = {
  ubereats: ["pain-au-chocolat"],
  skip: ["avocado-toast"],
};

/** Round up to the next price ending in one of the allowed endings. */
export function roundUpToEnding(amount: Cents, endings: readonly number[] = POLICY.appEndings): Cents {
  const dollars = Math.floor(amount / 100);
  const sorted = [...endings].sort((a, b) => a - b);
  for (const d of [dollars, dollars + 1]) {
    for (const e of sorted) {
      const c = d * 100 + e;
      if (c >= amount) return c as Cents;
    }
  }
  return ((dollars + 1) * 100 + (endings[endings.length - 1] ?? 0)) as Cents;
}

/** What an app should charge for a till price, by Harbour's policy. */
export const appPriceFor = (posCents: Cents): Cents =>
  roundUpToEnding(Math.round(posCents * (1 + POLICY.appMarkup)) as Cents);

/** The till prices of three plates before the August price round. */
const BEFORE_AUGUST: Partial<Record<MenuItemId, Cents>> = {
  "half-chicken": cents(2450),
  "salmon-plate": cents(2900),
  burger: cents(2050),
};

const isApp = (id: ChannelId): id is AppChannelId => id === "doordash" || id === "ubereats" || id === "skip";

/**
 * The menu as it currently stands on each channel. Mostly in line with the policy,
 * with the drift a real group accumulates, planted on purpose and checked by the
 * tests:
 *
 *   Uber Eats  three plates still priced from before the August till increase
 *   DoorDash   avocado toast at the till price, the markup never applied
 *   Skip       margherita $2 above policy; tofu bowl not listed at all;
 *              avocado toast under a name nobody has confirmed
 *   Website    latte still showing last year's price
 *
 * Returns a fresh object on every call, so a demo may change its copy freely.
 */
export function listings(): Listings {
  const out = {} as Listings;
  for (const ch of CHANNELS) {
    const rows: Listing[] = [];
    out[ch.id] = rows;
    for (const m of MENU) {
      if (isApp(ch.id) && !ON_APPS[ch.id](m)) continue;
      let price = ch.kind === "app" ? appPriceFor(m.posCents) : m.posCents;

      const before = BEFORE_AUGUST[m.id];
      if (ch.id === "ubereats" && before) price = appPriceFor(before);
      if (ch.id === "doordash" && m.id === "avocado-toast") price = m.posCents;
      if (ch.id === "skip" && m.id === "margherita") price = (appPriceFor(m.posCents) + 200) as Cents;
      if (ch.id === "skip" && m.id === "tofu-bowl") continue;
      if (ch.id === "website" && m.id === "latte") price = cents(550);

      rows.push({
        externalId: `${ch.id.slice(0, 2).toUpperCase()}-${m.id}`,
        name: NAMES[ch.id]?.[m.id] ?? m.name,
        itemId: m.id,
        mapping: SUGGESTED[ch.id]?.includes(m.id) ? "suggested" : "confirmed",
        cents: price,
      });
    }
  }
  return out;
}

/** The price a channel should show for an item under the policy: the app price on an app, the till price elsewhere. */
export const policyPriceFor = (channel: Channel, item: MenuItem): Cents =>
  channel.kind === "app" ? appPriceFor(item.posCents) : item.posCents;
