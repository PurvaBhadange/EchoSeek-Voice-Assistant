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
  await page.getByLabel("Speech provider").selectOption("browser");
  await page.getByLabel("Start recording").click();
  await page.evaluate(() => window.mic.onspeechstart());
  await expect(page.getByLabel("Make a splash in the pond")).toHaveAttribute(
    "data-rippling",
  );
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
  await expect(page.getByLabel("Question", { exact: true })).toHaveValue(
    "Where is Goa?",
  );
  await page.locator("form button[aria-label=Ask]").click();
  await expect(page.locator("#Ask .answer")).toContainText("Konkan");
  await page.locator("#Ask article summary").first().click();
  await page.getByText(/Browser dictation · Query/).click();
  await expect(
    page.getByText("Query time excludes browser dictation."),
  ).toBeVisible();
  await page.getByRole("button", { name: "History", exact: true }).click();
  await page.locator(".revisit").click();
  await expect(page.locator("#History article")).toContainText("Konkan");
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
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await page.getByLabel("Choose file").setInputFiles({
    name: "Comet.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "The tracking name of our first mission is Comet Sapphire.",
    ),
  });
  await page.getByRole("button", { name: "Add to library" }).click();
  await expect(page.locator(".document")).toContainText("Indexed");
  await page.reload();
  await page.getByRole("button", { name: "Explore", exact: true }).click();
  await page.getByLabel("Search phrase").fill("Comet Sapphire mission");
  await page.getByLabel("Minimum similarity", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(
    page.locator("#Explore").getByText("Comet.txt", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.getByRole("button", { name: "Library", exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByLabel("Delete Comet.txt").click();
  await expect(page.getByText(/Comet.txt/)).toHaveCount(0);
});

test("browser speech network failure offers server dictation without submitting", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        window.mic = this;
      }
      abort() {
        this.onend();
      }
    };
  });
  const calls = [];
  page.on("request", (req) => {
    if (req.method() === "POST") calls.push(new URL(req.url()).pathname);
  });
  await page.goto("/");
  const provider = page.getByLabel("Speech provider");
  await expect(provider).toHaveValue("whisper");
  await provider.selectOption("browser");
  await page.getByLabel("Start recording").click();
  await page.evaluate(() => {
    mic.onresult({ results: [[{ transcript: "Partial question" }]] });
    mic.onerror({ error: "network" });
  });
  await expect(page.getByRole("alert")).toContainText(
    "couldn’t reach its speech service",
  );
  await expect(page.getByRole("alert")).not.toContainText("permissions");
  await expect(provider).toHaveValue("whisper");
  await expect(page.getByLabel("Question", { exact: true })).toHaveValue(
    "Partial question",
  );
  expect(calls).toEqual([]);
  await page.getByLabel("Start recording").click();
  await expect(page.getByText(/Listening/)).toBeVisible();
  await page.waitForTimeout(3200);
  const transcription = page.waitForResponse("**/api/v1/transcribe");
  await page.getByLabel("Stop recording").click();
  await expect(page.getByLabel("Question", { exact: true })).toHaveValue(
    /vector embeddings/i,
    {
      timeout: 15000,
    },
  );
  expect(calls).toEqual(["/api/v1/transcribe"]);
  const { stt_ms } = await (await transcription).json();
  await page
    .getByLabel("Question", { exact: true })
    .fill("How do vector embeddings work?");
  const query = page.waitForResponse("**/api/v1/query");
  await page.locator("form button[aria-label=Ask]").click();
  await expect(page.locator("#Ask .answer")).toContainText("Vector embeddings");
  const { latency } = await (await query).json();
  const timing = page.locator("#Ask article summary").last();
  await expect(timing).toHaveText(
    `Whisper ${stt_ms.toFixed(1)} ms · Query ${latency.total_ms.toFixed(1)} ms`,
  );
  await page.getByRole("button", { name: "History", exact: true }).click();
  await page.locator(".revisit").click();
  const pastTiming = page.locator("#History article summary").last();
  await expect(pastTiming).toHaveText(
    `Whisper · Query ${latency.total_ms.toFixed(1)} ms`,
  );
  await page.locator("#History article summary").first().click();
  await pastTiming.click();
  await expect(page.getByText(/transcription time is not saved/)).toBeVisible();
  await page
    .locator("nav")
    .getByRole("button", { name: "Ask", exact: true })
    .click();
  await page
    .getByLabel("Question", { exact: true })
    .fill("Where is Goa located?");
  await page.locator("form button[aria-label=Ask]").click();
  await expect(page.locator("#Ask .answer")).toContainText("Konkan");
  await expect(timing).toHaveText(/^Query [\d.]+ ms$/);
});

test("microphone denial has separate guidance", async ({ page }) => {
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        window.mic = this;
      }
      abort() {}
    };
  });
  await page.goto("/");
  await page.getByLabel("Speech provider").selectOption("browser");
  await page.getByLabel("Start recording").click();
  await page.evaluate(() => mic.onerror({ error: "not-allowed" }));
  await expect(page.getByRole("alert")).toContainText(
    "Microphone access was denied",
  );
  await expect(page.getByLabel("Speech provider")).toHaveValue("browser");
});

test("compact voice console works without motion and cites the Hindi source", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await expect(page.locator(".suggestions")).toBeHidden();
  await page.getByText("Sample questions").click();
  await expect(page.getByLabel("Start recording")).toBeEnabled();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "चंद्रयान-3 कब उतरा था?" }).click();
  await expect(page.locator("#Ask .answer")).toContainText("23 अगस्त 2023");
  await page.getByText("Sources (1)").click();
  await expect(page.getByRole("link", { name: "Open source" })).toHaveAttribute(
    "href",
    "https://science.nasa.gov/mission/chandrayaan-3/",
  );
});

test("upload, ask one file, hear its passage and return to the whole library", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.speechSynthesis.speak = (utterance) => {
      window.spoken = utterance.text;
      utterance.onend?.();
    };
  });
  await page.goto("/");
  await expect(page.locator("#ask-title")).toHaveText(
    "Dive into your documents.",
  );
  await page.getByRole("button", { name: "Add document" }).click();
  await page.getByText("Title & source").click();
  await page.getByLabel("Title (optional)").fill("Field notes");
  await page
    .getByLabel("Or paste text")
    .fill("The tracking name of our first mission is Comet Sapphire.");
  await page.getByRole("button", { name: "Add to library" }).click();
  await page.getByRole("button", { name: "Ask this document" }).click();
  await expect(page.locator(".scope")).toContainText("Field notes");
  await expect(page.locator(".examples")).toHaveCount(0);
  const ask = async (question) => {
    await page.getByLabel("Question", { exact: true }).fill(question);
    await page.getByLabel("Question", { exact: true }).press("Enter");
  };
  await ask("What is the tracking name of our first mission?");
  await expect(page.locator("#Ask .answer")).toContainText("Comet Sapphire");
  await expect(page.locator(".attribution")).toContainText("Field notes");
  await page.getByRole("button", { name: "Listen" }).click();
  expect(await page.evaluate(() => window.spoken)).toContain("Comet Sapphire");
  await ask("Where is Goa located?");
  await expect(page.getByText("Insufficient evidence")).toBeVisible();
  await page.getByLabel("Search the whole library").click();
  await page.getByLabel("Question", { exact: true }).press("Enter");
  await expect(page.locator("#Ask .answer")).toContainText("Konkan");
  await page.getByRole("button", { name: "Library", exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByLabel("Delete Field notes").click();
  await expect(page.locator("#Library").getByText(/Field notes/)).toHaveCount(
    0,
  );
});

test("scrolling carries the draft through every depth and returns to Ask", async ({
  page,
}) => {
  await page.goto("/");
  const field = page.getByRole("textbox", { name: "Question", exact: true });
  await field.fill("Keep my draft");
  await page.evaluate(() => {
    window.offsets = [];
    window.addEventListener("scroll", () => window.offsets.push(scrollY));
  });
  await expect(page.locator("main > .level")).toHaveCount(4);
  const current = page.locator("nav [aria-current]");
  const offset = await page
    .locator("#Explore")
    .evaluate(
      (section) =>
        section.getBoundingClientRect().top -
        document.querySelector("header").offsetHeight,
    );
  await page.mouse.move(40, 320);
  await page.mouse.wheel(0, Math.round(offset * 0.55));
  await expect(current).toHaveText("Explore");
  const depth = () =>
    page.locator(".underwater").evaluate((c) => Number(c.dataset.depth));
  await expect.poll(depth).toBeGreaterThan(0.42);
  expect(await depth()).toBeLessThan(0.7);
  // One wheel notch passes through intermediate positions and can reverse.
  await expect
    .poll(() => page.evaluate(() => new Set(window.offsets).size))
    .toBeGreaterThan(2);
  await page.mouse.wheel(0, -Math.round(offset * 0.56));
  await expect.poll(depth).toBe(0);
  await page.locator("nav").getByText("History").click();
  await expect(current).toHaveText("History");
  await expect(page.locator("#history-title")).toBeInViewport();
  await page.locator("#History .dive-link").click();
  await expect(current).toHaveText("Library");
  await expect(page.locator("#library-title")).toBeInViewport();
  await page.getByRole("button", { name: "Back to the surface" }).click();
  await expect(current).toHaveText("Ask");
  await expect(field).toBeInViewport();
  await expect(field).toHaveValue("Keep my draft");
});

test("leaving the surface cancels recording without uploading", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const sent = [];
  page.on("request", (req) => {
    if (req.method() === "POST") sent.push(req.url());
  });
  await page.goto("/");
  await page.getByLabel("Start recording").click();
  await expect(page.getByText(/Listening/)).toBeVisible();
  await page.locator("nav").getByText("Explore").click();
  await expect(page.locator("#Explore input[name=q]")).toBeInViewport();
  await expect(page.getByLabel("Start recording")).toBeDisabled();
  await page.locator("nav").getByText("Ask").click();
  await expect(page.getByLabel("Start recording")).toBeEnabled();
  expect(sent).toEqual([]);
});

test("each depth keeps swimming at rest and reduced motion freezes the water", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForSelector(".record");
  await page.evaluate(async () => {
    const scene = new Image();
    scene.src = "/depth.webp";
    await scene.decode();
    await document.fonts.ready;
  });
  await expect(page.locator(".motion")).toHaveCount(0);
  const water = page.locator(".underwater");
  const capture = () =>
    water.evaluate((scene) => {
      const sample = document.createElement("canvas");
      sample.width = 96;
      sample.height = 54;
      sample.getContext("2d").drawImage(scene, 0, 0, 96, 54);
      // Keep assertion output compact on a failed frame comparison.
      const pixels = sample.getContext("2d").getImageData(0, 0, 96, 54).data;
      return pixels.reduce(
        (sum, value) => Math.imul(sum ^ value, 16777619),
        2166136261,
      );
    });
  for (const [index, section] of ["Explore", "History", "Library"].entries()) {
    await page.locator("nav").getByText(section, { exact: true }).click();
    await expect(page.locator("nav [aria-current]")).toHaveText(section);
    // Navigation updates before the next camera frame. The Library anchor
    // follows the end of the document on short viewports.
    if (section === "Library")
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
    await expect
      .poll(() => water.evaluate((c) => Number(c.dataset.depth)))
      .toBeCloseTo(index + 1, 2);
    await expect(water).toHaveCSS("opacity", "1");

    const still = await capture();
    await page.waitForTimeout(180);
    expect(await capture()).toEqual(still);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect.poll(capture).not.toEqual(still);
    const next = await capture();
    await expect.poll(capture).not.toEqual(next);
    await page.emulateMedia({ reducedMotion: "reduce" });
  }
  expect(errors).toEqual([]);
});

test("Explore refracts the surface and shifts the light below it at rest", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator("nav").getByText("Explore", { exact: true }).click();
  const water = page.locator(".underwater");
  await expect
    .poll(() => water.evaluate((c) => Number(c.dataset.depth)))
    .toBeCloseTo(1, 2);
  await page.evaluate(async () => {
    const art = new Image();
    art.src = "/depth.webp";
    await art.decode();
    await document.fonts.ready;
  });
  const sample = () =>
    water.evaluate((c) => {
      // Two strips in the sunlit water, above and below the wave field.
      const strip = document.createElement("canvas");
      strip.width = 80;
      strip.height = 20;
      const ctx = strip.getContext("2d");
      return [0.1, 0.36].map((y) => {
        ctx.drawImage(
          c,
          c.width * 0.51,
          c.height * y,
          c.width * 0.24,
          c.height * 0.09,
          0,
          0,
          80,
          20,
        );
        return Array.from(
          ctx.getImageData(0, 0, 80, 20).data.filter((_, i) => i % 4 === 0),
        );
      });
    });
  const still = await sample();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // A passing bubble or fish only affects a few pixels. Require a broad
  // change in illumination in both regions without moving the camera.
  await expect
    .poll(async () => {
      const current = await sample();
      return current.map(
        (pixels, j) =>
          pixels.filter((red, i) => Math.abs(red - still[j][i]) >= 6).length >
          pixels.length * 0.28,
      );
    })
    .toEqual([true, true]);
  await expect
    .poll(() => water.evaluate((c) => Number(c.dataset.depth)))
    .toBeCloseTo(1, 2);
});

test("general answers are explicit and visibly separate from document answers", async ({
  page,
}) => {
  await page.route("**/api/health", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), general_model: "test-model" },
    });
  });
  await page.route("**/api/v1/query", async (route) => {
    const body = route.request().postDataJSON();
    expect(body.answer_mode).toBe("general");
    expect(body.document_id).toBeUndefined();
    expect(body.use_gemini).toBe(false);
    await route.fulfill({
      json: {
        query: body.query,
        answer: "Example response",
        mode: "general",
        sources: [],
        latency: { total_ms: 10 },
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Settings" }).click();
  const mode = page.getByLabel("Answer mode");
  await expect(mode).toHaveValue("documents");
  await mode.selectOption("general");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator("#Ask")).toContainText("No documents or citations");
  await page.getByLabel("Question", { exact: true }).fill("What is gravity?");
  await page.getByLabel("Question", { exact: true }).press("Enter");
  await expect(page.locator("#Ask .answer")).toHaveText("Example response");
  await expect(page.locator("#Ask")).toContainText(
    "General AI · no document evidence",
  );
  await expect(page.locator("#Ask .source")).toHaveCount(0);
});

test("depth marks move with the camera and link to every section", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 820 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const gauge = page.getByRole("group", { name: "Pond depth" });
  await expect(gauge).toBeVisible();
  for (const name of ["Explore", "History", "Library", "Ask"]) {
    const mark = gauge.getByRole("button", { name: "Dive to " + name });
    await mark.click();
    await expect(mark).toHaveAttribute("aria-current", "location");
    await expect(page.locator("nav [aria-current]")).toHaveText(name);
    const pearl = await gauge.locator("i").boundingBox();
    const target = await mark.boundingBox();
    expect(
      Math.abs(pearl.y + pearl.height / 2 - target.y - target.height / 2),
    ).toBeLessThan(4);
  }
  await page.setViewportSize({ width: 320, height: 700 });
  await expect(gauge).toBeHidden();
  await expect(
    page
      .getByRole("button", { name: "Add document", exact: true })
      .locator("svg"),
  ).toBeVisible();
  await page.locator("nav").getByText("Library").click();
  await expect(page.locator("nav [aria-current]")).toHaveText("Library");
});

test("the pond theme survives a slow reload and extends to Settings", async ({
  page,
}) => {
  await page.goto("/");
  const settings = page.getByRole("button", { name: "Settings" });
  await expect(settings).toBeEnabled();
  const root = page.locator("html");
  const background = await root.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  );
  let release;
  const delay = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/api/health", async (route) => {
    await delay;
    await route.continue();
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  try {
    await expect(page.getByRole("status")).toContainText("Loading");
    await expect(page.getByText(/Sample library only/)).toBeVisible();
    await expect(page.locator("#Ask .question")).toBeVisible();
    await expect(root).toHaveCSS("color-scheme", "dark");
    await expect(root).toHaveCSS("background-color", background);
    await expect(page.locator("header")).toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)",
    );
  } finally {
    release();
  }
  await settings.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCSS("color-scheme", "dark");
  await expect(dialog.getByRole("combobox")).toHaveCSS("color-scheme", "dark");
  await dialog.getByLabel("Passage limit").fill("5");
  await dialog.getByRole("button", { name: "Done" }).click();
  await settings.click();
  await expect(dialog.getByLabel("Passage limit")).toHaveValue("5");
});

test("Ask frames a project answer and preserves the original wording under Sources", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const entry =
    "PRISM – Financial Crime Surveillance Platform\nPython, XGBoost, DuckDB, FalkorDB, FastAPI, React";
  await page
    .getByLabel("Or paste text")
    .fill("Background notes. ".repeat(180) + "\nProjects\n• " + entry);
  await page.getByRole("button", { name: "Add to library" }).click();
  await page.getByRole("button", { name: /Ask this document/ }).click();
  const question = page.getByLabel("Question", { exact: true });
  await question.fill(
    "What tech stack did I use while making the project Prism.",
  );
  await question.press("Enter");
  await expect(page.locator("#Ask .answer")).toHaveText(
    "PRISM uses Python, XGBoost, DuckDB, FalkorDB, FastAPI, and React.",
  );
  await page.getByText("Sources (1)").click();
  await expect(page.locator("#Ask blockquote")).toHaveText(entry);
});

test("the legacy API never receives private history or documents during deployment", async ({
  page,
}) => {
  const calls = [];
  await page.route("**/api/**", (route) => {
    calls.push(new URL(route.request().url()).pathname);
    return route.fulfill({ json: { status: "healthy" } });
  });
  await page.goto("/");
  await expect(page.getByText(/Sample library only/)).toBeVisible();
  await page.locator(".examples summary").click();
  await page.getByRole("button", { name: "What is RAG?" }).click();
  await expect(
    page.getByText(/Retrieval-augmented generation .* gives/).first(),
  ).toBeVisible();
  await expect(page.getByLabel("Choose file")).toHaveCount(0);
  await page.getByRole("button", { name: "Add document" }).click();
  await expect(page.locator("#library-title")).toHaveText("Your library.");
  const panels = page.locator("#Library .collection");
  await expect(panels.getByText("Uploads paused")).toBeVisible();
  await expect(panels.getByRole("button", { name: "Reconnect" })).toBeVisible();
  await panels.getByLabel("Or paste text").fill("Local draft");
  await expect(
    panels.getByRole("button", { name: "Add to library" }),
  ).toBeDisabled();
  expect([...new Set(calls)]).toEqual(["/api/health"]);
});

test("a rate-limited startup allows local samples and restores private uploads without reloading", async ({
  page,
}) => {
  let attempts = 0;
  const privateRequests = [];
  await page.route("**/api/health", (route) => {
    if (++attempts === 1)
      return route.fulfill({
        status: 429,
        headers: { "Retry-After": "6" },
        body: "Too many requests",
      });
    return route.continue();
  });
  page.on("request", (request) => {
    if (request.url().includes("/api/v1/")) privateRequests.push(request.url());
  });
  await page.goto("/");
  await expect(page.getByText(/Sample library only/)).toBeVisible();
  await expect(page.getByLabel("Choose file")).toHaveCount(0);
  await page.locator(".examples summary").click();
  await page.getByRole("button", { name: "What is RAG?" }).click();
  await expect(page.locator("#Ask .answer")).toContainText(
    "Retrieval-augmented generation",
  );
  expect(privateRequests).toEqual([]);
  const question = page.getByLabel("Question", { exact: true });
  await question.fill("My draft");
  await expect(page.getByLabel("Choose file")).toHaveCount(1, {
    timeout: 12000,
  });
  await expect(question).toHaveValue("My draft");
  expect(attempts).toBe(2);
  await expect(page.getByText(/Sample library only/)).toHaveCount(0);
});
