import { test, expect } from "@playwright/test";
import { createWater } from "../src/water.js";
import { school, scatter, swim } from "../src/pondScene.js";

test("koi scatter away from the impact and swim back on desktop and mobile", () => {
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
  ]) {
    const fish = school(w, h);
    const distance = () =>
      fish.reduce((sum, f) => sum + Math.hypot(f.x - w / 2, f.y - h / 2), 0) /
      fish.length;
    const before = distance();
    scatter(fish, w / 2, h / 2, 1.15);
    for (let i = 1; i <= 300; i++) {
      swim(fish, w, h, i / 30, 1 / 30);
      if (i === 30) expect(distance()).toBeGreaterThan(before * 1.2);
      expect(
        fish.every((f) => f.x >= 0 && f.x <= w && f.y >= 0 && f.y <= h),
      ).toBe(true);
    }
    expect(Math.abs(distance() - before)).toBeLessThan(before * 0.1);
  }
});

test("silence stays calm, audio onset makes one splash and cancel releases the mic", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const audio = context.createMediaStreamDestination();
      const tone = context.createOscillator(),
        gain = context.createGain();
      tone.connect(gain).connect(audio);
      gain.gain.value = 0;
      tone.start();
      await context.resume();
      window.setLevel = (level) => {
        gain.gain.value = level;
      };
      window.track = audio.stream.getAudioTracks()[0];
      return audio.stream;
    };
  });
  await page.goto("/");
  const water = page.getByLabel("Make a splash in the pond");
  await page.getByLabel("Start recording").click();
  await expect(page.getByText(/Listening/)).toBeVisible();
  await page.waitForTimeout(400);
  await expect(water).not.toHaveAttribute("data-rippling");
  await page.evaluate(() => window.setLevel(0.3));
  await expect(water).toHaveAttribute("data-rippling");
  await expect(water).not.toHaveAttribute("data-rippling", { timeout: 10000 });
  await page.evaluate(() => window.setLevel(0));
  await page.waitForTimeout(600);
  await page.evaluate(() => window.setLevel(0.3));
  await expect(water).toHaveAttribute("data-rippling");
  await page.getByRole("button", { name: "Cancel recording" }).click();
  expect(await page.evaluate(() => window.track.readyState)).toBe("ended");
});

test("reduced motion freezes the pond until motion is enabled, then taps can make ripples without a mic", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const water = page.getByLabel("Make a splash in the pond");
  await expect(water).toHaveAttribute("aria-disabled", "true");
  await page.mouse.click(54, 380);
  await expect(water).not.toHaveAttribute("data-rippling");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator(".pond")).toHaveAttribute("aria-disabled", "false");
  await page.mouse.click(54, 380);
  await expect(water).toHaveAttribute("data-rippling");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".pond")).toHaveAttribute("aria-disabled", "true");
  await expect(water).not.toHaveAttribute("data-rippling");
  await expect(page.getByLabel("Start recording")).toBeEnabled();
});

test("a continuous wake spreads away from the stroke and dies out", () => {
  const water = createWater(720, 480);
  const sample = (x, y) =>
    water.heightMap[
      (Math.floor(y / water.cell) + 2) * water.cols +
        Math.floor(x / water.cell) +
        2
    ];
  water.trail(60, 200, 510, 200);
  water.advance(1 / 90);
  // Interior points between input events must also be disturbed.
  for (const x of [120, 294, 450]) expect(sample(x, 200)).toBeLessThan(-0.1);
  expect(sample(294, 245)).toBe(0);
  water.advance(18 / 90);
  expect(Math.abs(sample(294, 245))).toBeGreaterThan(0.1);
  water.advance(2.5);
  expect(water.active).toBe(false);
  expect(water.heightMap.every((h) => h === 0)).toBe(true);
});

test("hover creates a wake with WebGL disabled and leaves the controls in place", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...options) {
      if (type === "webgl2") return null;
      return original.call(this, type, ...options);
    };
  });
  await page.goto("/");
  const pond = page.locator(".pond");
  await expect(pond).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const mic = page.getByLabel("Start recording");
  const before = await mic.boundingBox();
  await page.mouse.move(72, 300);
  await page.mouse.move(368, 338, { steps: 8 });
  await expect(pond).toHaveAttribute("data-rippling");
  await expect(page.locator(".water-layer")).toBeHidden();
  expect(await mic.boundingBox()).toEqual(before);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".pond")).toHaveAttribute("aria-disabled", "true");
  await page.mouse.move(100, 240, { steps: 4 });
  await expect(pond).not.toHaveAttribute("data-rippling");
});

test("a finger can start a fresh wake after holding still", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const pond = page.locator(".pond");
  await expect(pond).toBeVisible();
  const input = await page.context().newCDPSession(page);
  const touch = (type, x) =>
    input.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x ? [{ x, y: 360 }] : [],
    });
  await touch("touchStart", 28);
  await expect(pond).toHaveAttribute("data-rippling");
  await expect(pond).not.toHaveAttribute("data-rippling", { timeout: 10000 });
  await touch("touchMove", 115);
  await expect(pond).toHaveAttribute("data-rippling");
  await touch("touchEnd");
  await expect(page.getByLabel("Start recording")).toBeEnabled();
});

test.describe("lotuses above the water", () => {
  test.use({ hasTouch: true });
  test("petals and leaves stay dry on click, hover and touch after rotating the pond", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1672, height: 941 });
    await page.goto("/");
    const pond = page.locator(".pond");
    await expect(pond).toBeVisible();
    const dry = async (x, y) => {
      // Verify this is a real pond interaction, not a click intercepted by UI.
      expect(
        await pond.evaluate(
          (node, [x, y]) => document.elementFromPoint(x, y) === node,
          [x, y],
        ),
      ).toBe(true);
      await page.mouse.click(x, y);
      await expect(pond).not.toHaveAttribute("data-rippling");
      await page.touchscreen.tap(x, y);
      await expect(pond).not.toHaveAttribute("data-rippling");
    };
    // Outer petals beyond the original artwork's three foreground blooms.
    await dry(315, 160);
    await dry(229, 813);
    await dry(1445, 767);
    await dry(213, 146);
    await dry(135, 814);
    await dry(73, 781);
    await dry(1577, 778);
    await dry(1633, 733);
    await dry(65, 230);
    await dry(235, 275);
    await dry(1518, 115);
    await dry(1630, 616);
    await dry(1460, 755);
    await dry(1451, 910);
    await dry(273, 861);
    await dry(93, 683);
    await page.mouse.click(256, 781);
    await expect(pond).toHaveAttribute("data-rippling");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator(".pond")).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(page.locator(".pond")).toHaveAttribute(
      "aria-disabled",
      "false",
    );
    await dry(27, 135);
    await dry(363, 769);
    await dry(53, 121);
    await dry(12, 163);
    await dry(328, 780);
    await dry(375, 814);
    await page.touchscreen.tap(340, 714);
    await expect(pond).toHaveAttribute("data-rippling");
  });
});

test("both bottom koi feed in separate bursts and leave the plants", async () => {
  const { graze, reefSize } = await import("../src/feeding.js");
  for (const dir of [1, -1]) {
    const f = { dir, boost: 0, beat: 0 };
    const ctx = {
      save() {},
      restore() {},
      beginPath() {},
      arc() {},
      ellipse() {},
      fill() {},
    };
    let feeding = false,
      bites = 0,
      departed = false;
    for (let i = 0; i < 900; i++) {
      graze(
        ctx,
        () => {},
        f,
        1600,
        900,
        reefSize(1600, 900, false),
        190,
        1 / 60,
      );
      if (f.bite > 0.85 && !feeding) {
        expect(f.contact.weight).toBe(1);
        expect(f.contact.y).toBeGreaterThan(750);
        expect(dir === 1 ? f.contact.x : 1600 - f.contact.x).toBeLessThan(130);
        bites++;
      }
      feeding = f.bite > 0.85;
      if (bites && f.contact.weight === 0) departed = true;
    }
    expect(bites).toBeGreaterThanOrEqual(2);
    expect(departed).toBe(true);
  }
});

test("hover lifts a bloom and a lily pad without disturbing the water", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1672, height: 941 });
  await page.goto("/");
  const pond = page.locator(".pond");
  await expect(pond).toBeVisible();
  await page.evaluate(async () => {
    const image = new Image();
    image.src = "/pond.webp";
    await image.decode();
  });
  const sample = (x, y) =>
    pond.evaluate(
      (canvas, [x, y]) => {
        const pixels = canvas
          .getContext("2d")
          .getImageData(
            Math.round((x * canvas.width) / canvas.clientWidth) - 8,
            Math.round((y * canvas.height) / canvas.clientHeight) - 8,
            16,
            16,
          ).data;
        return pixels.reduce((sum, value) => sum + value, 0);
      },
      [x, y],
    );
  for (const [x, y] of [
    [213, 146],
    [65, 230],
  ]) {
    const before = await sample(x, y);
    await page.mouse.move(x, y);
    await expect
      .poll(async () => Math.abs((await sample(x, y)) - before))
      .toBeGreaterThan(1000);
    await expect(pond).not.toHaveAttribute("data-rippling");
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(pond).toHaveAttribute("aria-disabled", "true");
  const still = await sample(213, 146);
  await page.mouse.move(213, 146);
  await page.waitForTimeout(250);
  expect(await sample(213, 146)).toEqual(still);
});

test("pond banks keep the artwork ratio and the Ask controls fit the screen", async ({
  page,
}) => {
  const { pondLayout } = await import("../src/flowers.js");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("#Ask .question")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [1520, 718],
    [1916, 901],
    [1520, 727],
    [1890, 910],
    [1366, 640],
    [1024, 768],
    [390, 844],
    [360, 740],
  ]) {
    await page.setViewportSize({ width, height });
    const { slices, scale, extraY } = pondLayout(width, height);
    if (width / height >= 2) {
      expect(scale * 1672).toBeGreaterThan(width * 0.92);
      expect(146 * scale).toBeGreaterThan(height * 0.16);
      expect(extraY + 878 * scale).toBeLessThan(height);
    }
    for (const bank of [slices[0], slices.at(-1)]) {
      expect(bank[6] / bank[7]).toBeCloseTo(bank[2] / bank[3], 5);
    }
    await expect
      .poll(() =>
        page
          .locator("#Ask .dive-link")
          .evaluate((el) => el.getBoundingClientRect().bottom),
      )
      .toBeLessThanOrEqual(height);
    const box = await page.locator("#Ask .question").boundingBox();
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(2);
  }
});
