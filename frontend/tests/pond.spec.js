import { test, expect } from "@playwright/test";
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

test("reduced motion freezes the pond until play, then taps can make ripples without a mic", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const water = page.getByLabel("Make a splash in the pond");
  await expect(water).toHaveAttribute("aria-disabled", "true");
  await page.mouse.click(54, 380);
  await expect(water).not.toHaveAttribute("data-rippling");
  await page.getByLabel("Play pond animation").click();
  await page.mouse.click(54, 380);
  await expect(water).toHaveAttribute("data-rippling");
  await page.getByLabel("Pause pond animation").click();
  await expect(water).not.toHaveAttribute("data-rippling");
  await expect(page.getByLabel("Start recording")).toBeEnabled();
});
