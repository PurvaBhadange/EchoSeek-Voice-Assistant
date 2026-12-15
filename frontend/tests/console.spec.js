import { test, expect } from "@playwright/test";

test("dictation accumulates earlier results and stops before review", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        window.mic = this;
      }
      stop() {
        this.stopped = true;
        this.onend();
      }
      abort() {
        this.stopped = true;
      }
    };
  });
  await page.goto("/");
  await page.getByLabel("Start recording").click();
  await page.evaluate(() => {
    window.mic.onresult({
      resultIndex: 0,
      results: [[{ transcript: "Where is" }]],
    });
    window.mic.onresult({
      resultIndex: 1,
      results: [[{ transcript: "Where is" }], [{ transcript: "Goa?" }]],
    });
  });
  await page.getByLabel("Stop recording").click();
  expect(await page.evaluate(() => window.mic.stopped)).toBe(true);
  await expect(page.getByLabel("Question")).toHaveValue("Where is Goa?");
  await page.locator("form button[aria-label=Ask]").click();
  await expect(page.locator(".answer")).toContainText("Konkan");
  await page.getByRole("button", { name: "History" }).click();
  await expect(page.locator("article")).toContainText("Where is Goa?");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Clear history" }).click();
  await expect(page.getByText("No saved questions yet.")).toBeVisible();
});

test("Sarvam mode sends real WAV bytes without a client transcript", async ({
  page,
}) => {
  await page.route("**/api/health", async (route) => {
    const res = await route.fetch();
    await route.fulfill({
      json: { ...(await res.json()), sarvam_model: "saaras:v3" },
    });
  });
  let payload;
  await page.route("**/api/v1/voice-query", async (route) => {
    payload = route.request().postDataBuffer();
    await route.fulfill({
      status: 502,
      json: { detail: "Transcription failed" },
    });
  });
  await page.goto("/");
  await page.getByLabel("Speech provider").selectOption("sarvam");
  await page.getByLabel("Start recording").click();
  await expect(page.getByText(/Listening/)).toBeVisible();
  await page.waitForTimeout(1200);
  await page.getByLabel("Stop recording").click();
  await expect(page.getByRole("alert")).toContainText("Transcription failed");
  expect(payload.includes('name="prompt"')).toBeFalsy();
  const offset = payload.indexOf("RIFF");
  expect(offset).toBeGreaterThan(0);
  expect(payload.readUInt32LE(offset + 24)).toBe(16000);
  expect(payload.readUInt16LE(offset + 22)).toBe(1);
  expect(payload.readUInt32LE(offset + 40)).toBeGreaterThan(0);
});

test("mobile library, vector search, deletion and settings", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 810 });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("dialog")).toContainText("multilingual-e5-small");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Library" }).click();
  await page.getByLabel("Choose file").setInputFiles({
    name: "Comet.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "The tracking name of our first mission is Comet Sapphire.",
    ),
  });
  await page.getByRole("button", { name: "Add to library" }).click();
  await expect(page.getByRole("status")).toContainText("indexed");
  await page.reload();
  await page.getByRole("button", { name: "Explore" }).click();
  await page.getByLabel("Search phrase").fill("Comet Sapphire mission");
  await page.getByLabel("Minimum similarity", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("Comet.txt", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.getByRole("button", { name: "Library" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByLabel("Delete Comet.txt").click();
  await expect(page.getByText(/Comet.txt/)).toHaveCount(0);
});
