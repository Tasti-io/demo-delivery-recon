/**
 * Captures the README images and the social card from the running app. Real captures
 * only: `npm run media` builds, serves and photographs the page with the date pinned, so
 * the images match the numbers in the README. Skipped in the normal e2e run.
 */
import { expect, type Page, test } from "@playwright/test";

test.skip(!process.env.MEDIA, "set MEDIA=1 (npm run media) to capture");
test.describe.configure({ mode: "serial" });

const OUT = "docs/media";
/** The date every capture is taken on, so dates in the images never drift from the README. */
const AS_OF = "2026-12-13";

async function open(page: Page, theme: "light" | "dark", motion: "reduce" | "no-preference" = "reduce") {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: motion });
  await page.goto(`/?asOf=${AS_OF}`);
  if (motion === "reduce") await expect(page.getByTestId("recon")).toHaveAttribute("data-phase", "4");
  await page.evaluate(() => document.fonts.ready);
  // Element captures scroll the page; keep the sticky bar from landing on top of them.
  await page.addStyleTag({ content: ".topbar{position:static !important}" });
  await page.waitForTimeout(500);
}

/** A slice of the full page, from the top of `selector`, `height` pixels tall. */
async function slice(page: Page, selector: string, height: number, path: string) {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} is not on the page`);
  const top = box.y + (await page.evaluate(() => window.scrollY));
  const width = page.viewportSize()?.width ?? 1440;
  await page.screenshot({ path, fullPage: true, clip: { x: 0, y: top, width, height } });
}

test("desktop captures", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  for (const theme of ["light", "dark"] as const) {
    await open(page, theme);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${OUT}/hero-${theme}.png` });
    await slice(page, "#tool", 1180, `${OUT}/overview-${theme}.png`);
    await page.locator("#exceptions").screenshot({ path: `${OUT}/exceptions-${theme}.png` });
  }

  await open(page, "light");
  await page.locator("[data-testid=app-doordash]").scrollIntoViewIfNeeded();
  await page.locator("section[aria-labelledby=apps-title]").screenshot({ path: `${OUT}/apps-light.png` });
  await page.locator("#how").screenshot({ path: `${OUT}/how-it-works-light.png` });

  // The matching sequence, caught mid-run: orders to tickets done, statements to deposits running.
  await page.evaluate(() => sessionStorage.clear());
  await open(page, "light", "no-preference");
  await expect(page.getByTestId("recon")).toHaveAttribute("data-phase", "3", { timeout: 10_000 });
  await page.waitForTimeout(120);
  await page.locator("section[aria-labelledby=match-title]").screenshot({ path: `${OUT}/matching-light.png` });

  // Social card, 1200 x 630.
  await page.setViewportSize({ width: 1200, height: 630 });
  await open(page, "light");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "public/og.png" });
});

test("mobile captures", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  for (const theme of ["light", "dark"] as const) {
    await open(page, theme);
    await slice(page, "#tool", 1500, `${OUT}/mobile-${theme}.png`);
  }
});
