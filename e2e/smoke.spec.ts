/**
 * The smoke test: the page loads, the reconciliation comes through the real API function
 * with the planted findings, the filters and the drill-down work, any row can be traced
 * by number, and the frame works in both themes and at phone width. No network beyond
 * localhost.
 */
import { expect, type Page, test } from "@playwright/test";

test.skip(Boolean(process.env.MEDIA), "media capture run");

async function open(page: Page, motion: "reduce" | "no-preference" = "reduce") {
  await page.emulateMedia({ reducedMotion: motion });
  await page.goto("/");
  await expect(page.getByTestId("recon")).toHaveAttribute("data-phase", "4", { timeout: 15_000 });
  await expect(page.getByTestId("summary")).toBeVisible();
}

test("the reconciliation loads end to end with the planted findings", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Where the delivery money went");
  await expect(page.getByTestId("match-caption")).toHaveText("Done. $1,305.90 to chase, in 9 exceptions.");
  await expect(page.getByTestId("join-tickets")).toContainText("1,438 of 1,440 matched");
  await expect(page.getByTestId("join-deposits")).toContainText("19 of 24 exact");
  await expect(page.getByTestId("summary")).toContainText("$1,305.90");
  await expect(page.getByTestId("gap-share")).toContainText("2.18%");

  const list = page.getByTestId("exceptions");
  await expect(list.getByRole("listitem")).toHaveCount(9);
  await expect(page.getByTestId("exceptions-total")).toHaveText("$1,305.90");
  await expect(page.getByTestId("aside").getByRole("listitem")).toHaveCount(4);
  await expect(page.getByTestId("aside")).toContainText("POS ticket T49990");
  await expect(page.getByTestId("in-transit").getByRole("listitem")).not.toHaveCount(0);
  for (const app of ["doordash", "ubereats", "skip"]) await expect(page.getByTestId(`app-${app}`)).toBeVisible();
  await expect(page.getByText("not a claim about any app", { exact: false })).toBeVisible();
});

test("filters narrow the list and the total comes from the server", async ({ page }) => {
  await open(page);
  const list = page.getByTestId("exceptions");
  await page.getByRole("button", { name: /^Short deposit/ }).click();
  await expect(page.getByRole("button", { name: /^Short deposit/ })).toHaveAttribute("aria-pressed", "true");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText("$37.40 short");
  await expect(page.getByTestId("exceptions-total")).toHaveText("$37.40");

  await page.getByRole("button", { name: /^Refund commission/ }).click();
  await expect(list.getByRole("listitem")).toHaveCount(7);
  await page.getByRole("button", { name: /^All/ }).click();
  await expect(list.getByRole("listitem")).toHaveCount(9);
});

test("selecting an exception shows its journey across the three sources", async ({ page }) => {
  await open(page);
  const journey = page.getByTestId("journey");
  // The largest first: the payout that never landed.
  await expect(journey.getByTestId("step-bank")).toContainText("Never landed");
  await expect(journey.getByTestId("verdict")).toContainText("No deposit has landed");

  await page.getByRole("button", { name: /Deposit came in short/ }).click();
  await expect(journey.getByTestId("step-bank")).toContainText("Landed short");
  await expect(journey.getByTestId("step-bank")).toContainText("$37.40 short");

  await page
    .getByRole("button", { name: /Commission kept on a full refund/ })
    .first()
    .click();
  await expect(journey.getByTestId("step-statement")).toContainText("Refunded, commission kept");
  await expect(journey.getByTestId("step-pos")).toContainText("Rung up at the till");
});

test("any order, ticket or statement can be traced by number", async ({ page }) => {
  await open(page);
  const journey = page.getByTestId("journey");
  const input = page.getByLabel("Trace any order, ticket or statement");

  await input.fill("t49990");
  await page.getByRole("button", { name: "Trace", exact: true }).click();
  await expect(journey).toHaveAttribute("data-id", "SK-999901");
  await expect(journey.getByTestId("step-statement")).toContainText("On no statement");

  await page.getByRole("button", { name: "A clean order" }).click();
  await expect(journey.getByTestId("verdict")).toContainText("Matched three ways");

  await input.fill("DO-1");
  await page.getByRole("button", { name: "Trace", exact: true }).click();
  await expect(page.getByTestId("trace-status")).toContainText("No order, ticket or statement is numbered DO-1");
});

test("the matching plays once on a first visit, and replays on request", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const recon = page.getByTestId("recon");
  await expect(recon).toHaveAttribute("data-phase", /[123]/);
  await expect(page.getByTestId("join-tickets")).toHaveAttribute("data-active", "true");
  await expect(recon).toHaveAttribute("data-phase", "4", { timeout: 10_000 });

  await page.reload();
  await expect(recon).toHaveAttribute("data-phase", "4");

  await page.getByRole("button", { name: "Replay the matching" }).click();
  await expect(recon).not.toHaveAttribute("data-phase", "4");
  await expect(recon).toHaveAttribute("data-phase", "4", { timeout: 10_000 });
});

test("the API refuses bad input with a sentence", async ({ request }) => {
  const bad = await request.get("/api/trace?id=%3Cscript%3E");
  expect(bad.status()).toBe(400);
  expect((await bad.json()).error).toContain("letters, digits and dashes");
  const date = await request.get("/api/recon?asOf=2026-02-30");
  expect(date.status()).toBe(400);
  const ok = await request.get("/api/recon?asOf=2026-10-06");
  expect((await ok.json()).totals.toLookAtCents).toBe(130590);
});

test("the theme toggle switches and remembers", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
});

test("how it works and the footer frame the tool", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Three sources that never meet/ })).toBeAttached();
  await expect(page.getByRole("listitem").filter({ hasText: "Statements to deposits" }).first()).toBeAttached();
  await expect(page.getByText("Harbour & Co is invented. The machinery is not.", { exact: false })).toBeAttached();
  await expect(page.getByRole("link", { name: "All demos" }).first()).toHaveAttribute("href", "https://demo.tasti.io");
});

test("nothing overflows sideways", async ({ page }) => {
  await open(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
