import { expect, test } from "@playwright/test";
import catalog from "../src/catalog.json" with { type: "json" };

test("every catalog entry has local images and a working detail link", async ({ page, request }) => {
  await page.goto("/?view=list");
  const works = catalog.flatMap(c => c.works);
  expect(works).toHaveLength(26);
  await expect(page.locator(".row")).toHaveCount(works.length);
  for (const work of works) {
    await expect(page.locator('a[href="/work/' + work.id + '"] img')).toHaveAttribute("alt", work.alt);
    for (const suffix of ["", "-small", "-preview"]) {
      const response = await request.head("/art/" + work.id + suffix + ".webp");
      expect(response.headers()["content-type"]).toContain("image/webp");
    }
  }
  await page.locator(".row a").first().click();
  await expect(page.locator(".description")).toContainText("sculpted with clay");
  await page.getByRole("button", { name: "View full image" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("walk, zoom, step back, open and bookmark an artwork", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading")).toHaveText("Gouache");
  await page.mouse.click(720,420);
  await expect(page.locator(".looking")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".looking")).toHaveCount(0);
  await page.mouse.click(720,420);
  await expect(page.locator(".looking")).toBeVisible();
  await page.mouse.click(720,420);
  await expect(page).toHaveURL(/work\/gouache-03/);
  await page.getByRole("button", { name: /^Save —/ }).click();
  await page.getByRole("link", { name: "Saved works (1)" }).click();
  await page.reload();
  await expect(page.locator(".saved-grid h2")).toHaveText("Gouache 03");
  await page.getByRole("button", { name: /^Remove from saved/ }).click();
  await expect(page.locator(".empty")).toBeVisible();
});

test("all collections can be visited from the gallery and the hanging line", async ({ page }) => {
  await page.goto("/");
  await page.locator("h1").waitFor();
  const names = new Set();
  for (let i = 0; i < catalog.length; i++) {
    await expect(page.locator("h1")).toHaveText(catalog[(i + 2) % catalog.length].name);
    names.add(await page.locator("h1").textContent());
    await page.getByRole("button", { name: "Next collection" }).click();
  }
  expect(names.size).toBe(catalog.length);
  await page.locator(".enter").click();
  await expect(page).toHaveURL(/collections\/gouache/);
  await expect(page.locator(".line-title h2")).toHaveText("Sunset by Santorini");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".line-title h2")).toHaveText("Gouache 02");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/work\/gouache-02/);
  await page.getByRole("link", { name: "Collections", exact: true }).click();
  await page.getByRole("button", { name: /Open Mixed Media/ }).click();
  await expect(page).toHaveURL(/collections\/mixed-media/);
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(page.locator(".row")).toHaveCount(3);
});

test("search by description, use the keyboard, and retain theme", async ({ page }) => {
  await page.goto("/");
  await page.locator("h1").waitFor();
  await page.keyboard.press("Control+k");
  const input = page.getByRole("textbox");
  await expect(input).toBeFocused();
  await input.fill("clay");
  await input.press("Enter");
  await expect(page).toHaveURL(/work\/mixed-media-01/);
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByText("Info", {exact:true}).click();
  await expect(page.locator(".bio")).toContainText("lava281995@gmail.com");
});

test("touch navigation, search and mobile bookmarks", async ({ browser, baseURL }) => {
  const page = await browser.newPage({baseURL, isMobile:true, hasTouch:true,
    viewport:{width:390,height:844}, reducedMotion:"reduce"});
  await page.goto("/");
  await page.getByRole("button", {name:"Open menu"}).tap();
  await page.getByRole("link", {name:"Collections", exact:true}).tap();
  await page.getByRole("button", {name:"Search",exact:true}).tap();
  await page.getByRole("textbox").fill("Prague");
  await page.locator(".result").first().tap();
  await expect(page).toHaveURL(/work\/mixed-media-02/);
  await page.getByRole("button", {name:/^Save —/}).tap();
  await page.getByRole("link", {name:"Saved works (1)"}).tap();
  await expect(page.locator(".saved-grid h2")).toHaveText("Old Town, Prague at dusk");
  await page.close();
});

test("dragging moves the gallery without triggering a close-up", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Gouache");
  const item = page.locator(".wall:not(.inner) [aria-label='Look closer — Gouache 03']");
  const before = await item.boundingBox();
  await page.mouse.move(720, 430);
  await page.mouse.down();
  await page.mouse.move(860, 430, {steps: 8});
  await page.mouse.up();
  await expect(page.locator(".looking")).toHaveCount(0);
  await expect.poll(async () => (await item.boundingBox())?.x).toBeGreaterThan(before!.x);
});
