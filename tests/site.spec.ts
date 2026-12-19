import { expect, test } from "@playwright/test";
import catalog from "../src/catalog.json" with { type: "json" };
import { art } from "../src/data";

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

test("search by description and use the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.locator("h1").waitFor();
  await page.keyboard.press("Control+k");
  const input = page.getByRole("textbox");
  await expect(input).toBeFocused();
  await input.fill("clay");
  await input.press("Enter");
  await expect(page).toHaveURL(/work\/mixed-media-01/);
  await page.getByText("Info", {exact:true}).click();
  await expect(page.locator(".bio")).toContainText("lava281995@gmail.com");
});

test("start in dark mode even on light devices and remember a visitor's choice", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "dark");
});

test("direct visits stay dark when browser storage is unavailable", async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("Storage blocked"); } });
  });
  await page.goto("/work/gouache-03");
  await expect(page.locator(".hero-art .picture-light")).toBeVisible();
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("touch navigation, search and mobile bookmarks", async ({ browser, baseURL }) => {
  const page = await browser.newPage({baseURL, isMobile:true, hasTouch:true,
    viewport:{width:390,height:844}, reducedMotion:"reduce"});
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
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

test("dragging right walks back and moves paintings left without zooming", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Gouache");
  const item = page.locator(".wall:not(.inner) [aria-label='Look closer — Gouache 03']");
  const before = await item.boundingBox();
  await page.mouse.move(720, 430);
  await page.mouse.down();
  await page.mouse.move(860, 430, {steps: 8});
  await page.mouse.up();
  await expect(page.locator(".looking")).toHaveCount(0);
  await expect.poll(async () => (await item.boundingBox())?.x).toBeLessThan(before!.x);
});

test("wheel steps are bounded, combine both axes and exit a close-up", async ({page}) => {
  await page.goto("/");
  const item = page.locator(".wall:not(.inner) [aria-label='Look closer — Gouache 03']");
  const before = (await item.boundingBox())!.x;
  await page.mouse.move(720,420);
  await page.mouse.wheel(0,1200);
  await expect.poll(async () => (await item.boundingBox())?.x).toBeGreaterThan(before+40);
  expect((await item.boundingBox())!.x).toBeLessThan(before+100);
  await page.mouse.wheel(-60,-60);
  await expect.poll(async () => (await item.boundingBox())?.x).toBeCloseTo(before,0);
  await page.mouse.click(720,420);
  await expect(page.locator(".looking")).toBeVisible();
  await page.mouse.wheel(0,90);
  await expect(page.locator(".looking")).toHaveCount(0);
  await expect(page.locator("body")).toHaveJSProperty("scrollTop",0);
});

test("mobile vertical swipes advance the gallery, horizontal swipes reverse it", async ({browser,baseURL}) => {
  const page = await browser.newPage({baseURL,isMobile:true,hasTouch:true,
    viewport:{width:390,height:844},reducedMotion:"reduce"});
  await page.goto("/");
  await expect(page.locator(".steer:visible")).toHaveCount(0);
  const item = page.locator(".wall:not(.inner) [aria-label='Look closer — Gouache 03']");
  const initial = (await item.boundingBox())!.x;
  const client = await page.context().newCDPSession(page);
  async function swipe(dx:number,dy:number) {
    for (let step=0;step<=6;step++) {
      await client.send("Input.dispatchTouchEvent",{type:step?"touchMove":"touchStart",
        touchPoints:[{x:195+dx*step/6,y:406+dy*step/6}]});
    }
    // A held release measures just the drag, without the flick impulse.
    await page.waitForTimeout(120);
    await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  }
  await swipe(0,-90);
  await expect.poll(async () => (await item.boundingBox())?.x).toBeGreaterThan(initial+70);
  await swipe(90,0);
  await expect.poll(async () => (await item.boundingBox())?.x).toBeCloseTo(initial,0);
  await expect(page.locator(".looking")).toHaveCount(0);
  await page.close();
});

test("collection covers and all detail images use the extracted artwork", async ({page}) => {
  await page.goto("/collections?view=list");
  const covers = await page.locator(".cover img").evaluateAll(images => images.map(img => img.getAttribute("src")));
  expect(covers.length).toBeGreaterThanOrEqual(catalog.length);
  for (const url of covers) expect(url).toContain("-preview.webp");
  for (const group of catalog) {
    for (const work of group.works) {
      const [width,height,alpha] = await page.evaluate(async (url) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        const ctx = document.createElement("canvas").getContext("2d")!;
        ctx.drawImage(img,0,0);
        return [img.naturalWidth,img.naturalHeight,ctx.getImageData(0,0,1,1).data[3]];
      }, art(work, "full"));
      expect([width,height]).toEqual([work.width,work.height]);
      if (["mixed-media-01","gouache-06","whimsical-minis-02","whimsical-minis-03"].includes(work.id)) expect(alpha).toBe(0);
    }
  }
});

test("edge steering walks toward the pointer and stops in the center or during search", async ({page}) => {
  await page.goto("/");
  const walk = page.locator(".walk");
  const item = page.locator(".wall:not(.inner) [aria-label='Look closer — Gouache 03']");
  const position = async () => (await item.boundingBox())!.x;
  const origin = await position();
  // Start from the settled view, then enable continuous motion.
  await page.emulateMedia({reducedMotion:"no-preference"});
  await expect(page.locator(".walk-hint")).toContainText("Move to either edge");
  await page.mouse.move(1320,405);
  await expect(page.getByRole("button", {name:"Walk right"})).toHaveAttribute("data-active","true");
  await expect.poll(position).toBeLessThan(origin-20);
  await page.mouse.move(720,440);
  await expect(walk).toHaveAttribute("data-direction","0");
  await page.waitForTimeout(450);
  const paused = await position();
  await page.mouse.move(830,390);
  await page.waitForTimeout(300);
  expect(await position()).toBeCloseTo(paused,1);
  await page.mouse.move(90,420);
  await expect(page.getByRole("button", {name:"Walk left"})).toHaveAttribute("data-active","true");
  await expect.poll(position).toBeGreaterThan(paused+20);
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("textbox")).toBeFocused();
  await expect(walk).toHaveAttribute("data-direction","0");
  await page.mouse.move(35,440);
  await expect(walk).toHaveAttribute("data-direction","0");
  await page.keyboard.press("Escape");
  await page.mouse.move(1420,75);
  await expect(walk).toHaveAttribute("data-direction","0");
});

test("side arrow clicks take one step with reduced motion and close-ups block steering", async ({page}) => {
  await page.goto("/");
  const item = page.locator(".wall:not(.inner) [aria-label='Look closer — Gouache 03']");
  const origin = (await item.boundingBox())!.x;
  await page.mouse.move(1400,450);
  await expect(page.locator(".walk")).toHaveAttribute("data-direction","0");
  await page.getByRole("button", {name:"Walk right"}).click();
  await expect.poll(async () => (await item.boundingBox())!.x).toBeLessThan(origin-60);
  await page.getByRole("button", {name:"Walk left"}).click();
  await expect.poll(async () => (await item.boundingBox())!.x).toBeCloseTo(origin,1);
  await page.mouse.click(720,420);
  await expect(page.locator(".looking")).toBeVisible();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.mouse.move(1400,450);
  await expect(page.locator(".steer")).toHaveCount(0);
  await expect(page.locator(".walk")).toHaveAttribute("data-direction","0");
});

test.describe("gallery audio", () => {
  // Observe the real Web Audio graph without replacing decoding or playback.
  test.beforeEach(async ({page}) => {
    await page.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function(when, offset, duration) {
        start.call(this, when, offset, duration);
        if (this.context.state === "running" && this.buffer) {
          const frames = this.buffer.getChannelData(0);
          const sample = Math.round((offset ?? 0) * this.buffer.sampleRate);
          const audible = frames.subarray(sample, sample + 12000).some(value => Math.abs(value) > .01);
          const data = document.body.dataset;
          if (audible && this.buffer.numberOfChannels === 2) data.zooms = String(Number(data.zooms ?? 0) + 1);
          else if (audible) data.steps = (data.steps ?? "") + offset + ",";
        }
      };
    });
  });

  test("one sound per step, silent collection skips, persistent mute", async ({page}) => {
    await page.goto("/");
    const sound = page.getByRole("button", {name:"Gallery sounds"});
    const body = page.locator("body");
    await page.locator(".sound-toggle").click();
    await expect(sound).toHaveAttribute("aria-pressed","true");
    await page.mouse.click(720,420);
    await expect(page.locator(".looking")).toBeVisible();
    await expect(body).toHaveAttribute("data-zooms","1");
    await page.keyboard.press("Escape");
    await page.getByRole("button", {name:"Next collection"}).click();
    await page.getByRole("button", {name:"Walk left"}).click();
    await expect(body).toHaveAttribute("data-steps","0,");
    await page.waitForTimeout(300);
    await page.keyboard.press("ArrowRight");
    await expect(body).toHaveAttribute("data-steps","0,0.75,");
    await sound.click();
    await expect(sound).toHaveText("Sound off");
    await page.reload();
    await expect(sound).toHaveText("Sound off");
    await page.mouse.click(720,420);
    await expect(page.locator(".looking")).toBeVisible();
    await expect(body).not.toHaveAttribute("data-zooms",/.+/);
    await page.keyboard.press("Escape");
    await page.getByRole("button", {name:"Walk right"}).click();
    await page.waitForTimeout(300);
    await expect(body).not.toHaveAttribute("data-steps",/.+/);
    await sound.click();
    await expect(sound).toHaveText("Sound on");
    await page.mouse.move(725,420);
    await page.mouse.wheel(0,120);
    await expect(body).toHaveAttribute("data-steps","0,");
  });

  test("zoom cues follow the artwork into detail and full screen, without sounding on zoom out", async ({page}) => {
    await page.goto("/");
    const body = page.locator("body");
    await page.mouse.click(720,420);
    await expect(body).toHaveAttribute("data-zooms","1");
    await page.waitForTimeout(650);
    await page.mouse.click(720,420);
    await expect(page).toHaveURL(/work\/gouache-03/);
    await expect(body).toHaveAttribute("data-zooms","2");
    await page.waitForTimeout(650);
    await page.locator(".hero-art").click();
    await expect(body).toHaveAttribute("data-zooms","3");
    await page.waitForTimeout(650);
    await page.getByRole("button", {name:"Zoom in"}).click();
    await expect(body).toHaveAttribute("data-zooms","4");
    await page.waitForTimeout(650);
    await page.getByRole("button", {name:"Zoom out"}).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", {name:"Gallery sounds"}).click();
    await page.locator(".hero-art").click();
    await expect(body).toHaveAttribute("data-zooms","4");
    await expect(body).not.toHaveAttribute("data-steps",/.+/);
  });

  test("walking activates audio, repeats at the edge and stops at the center", async ({page}) => {
    await page.goto("/");
    await page.getByRole("button", {name:"Walk right"}).click();
    const body = page.locator("body");
    await expect(body).toHaveAttribute("data-steps","0,");
    await page.emulateMedia({reducedMotion:"no-preference"});
    await expect(page.locator(".walk-hint")).toContainText("Move to either edge");
    await page.mouse.move(1425,445);
    await expect(body).toHaveAttribute("data-steps",/^0,0\.75,1\.5,/);
    await page.mouse.move(720,420);
    const paused = await body.getAttribute("data-steps");
    await page.waitForTimeout(850);
    expect(await body.getAttribute("data-steps")).toBe(paused);
  });
});

test("picture lights follow the theme and stay clear of gallery controls", async ({page}) => {
  await page.goto("/");
  const lamps = page.locator(".painting .picture-light");
  await expect(lamps.first()).toBeVisible();
  await expect(lamps).toHaveCount(await page.locator(".painting img").count());
  await page.mouse.click(720,420);
  const selected = page.locator(".painting[aria-label^='Open artwork']");
  await expect(selected).toHaveCount(1);
  for (const [width,height] of [[1440,900],[390,844],[320,568],[844,390]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator(".floor")).toHaveAttribute("width",String(width));
    const lamp = (await selected.locator(".picture-light").boundingBox())!;
    const picture = (await selected.locator("img").boundingBox())!;
    const caption = (await page.locator(".gallery-caption").boundingBox())!;
    expect(lamp.y).toBeGreaterThan(67);
    expect(lamp.y + lamp.height).toBeLessThan(picture.y);
    expect(picture.y + picture.height).toBeLessThan(caption.y);
    expect(lamp.x + lamp.width/2).toBeCloseTo(picture.x + picture.width/2,0);
  }
  await page.goto("/collections/gouache");
  await expect(page.locator(".sheet .picture-light").first()).toBeVisible();
  await page.goto("/work/gouache-06");
  await expect(page.locator(".hero-art .picture-light")).toBeVisible();
  await page.locator(".hero-art").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("dialog .picture-light")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", {name:"Switch to light mode"}).click();
  await expect(page.locator(".hero-art .picture-light")).toBeHidden();
});
