import { test, expect } from "@playwright/test";

const ROUTES = ["start","woerter","karten","grammatik","uebungen","hoeren","lesen","schreiben","sprechen","dialog","tutor","satzlabor","aussprache","pruefung","fehlerbuch","fortschritt","persisch"];

// Open the app with optional saved progress; onboarding skipped unless asked for.
async function open(page, { state = {}, onboarding = false, hash = "start" } = {}) {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(([st, ob]) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.clear();
      localStorage.setItem("nwb1-v1", JSON.stringify(ob ? st : { onb: 1, ...st }));
      sessionStorage.setItem("seeded", "1");
    }
  }, [state, onboarding]);
  await page.goto(`/#${hash}`);
  await page.waitForSelector("#app > *");
  return errors;
}
const go = async (page, r) => { await page.evaluate(h => { location.hash = h; }, r); await page.waitForTimeout(120); };

test("every section renders without script errors (chapters 1 and 12)", async ({ page }) => {
  const errors = await open(page);
  for (const ch of ["1", "12"]) {
    await page.selectOption("#chsel", ch);
    for (const r of ROUTES) { await go(page, r); await expect(page.locator("#app")).not.toBeEmpty(); }
  }
  expect(errors).toEqual([]);
});

test("grouped navigation shows the right sections", async ({ page, isMobile }) => {
  await open(page);
  const groups = isMobile ? page.locator("#bnav a") : page.locator("#groups a");
  await expect(groups).toHaveCount(5);
  await groups.filter({ hasText: "Üben" }).click();
  await expect(page.locator("#subnav a")).toHaveText(["Übungen", "Hören", "Schreiben", "Sprechen"]);
  await expect(page.locator("#subnav a.on")).toHaveAttribute("aria-current", "page");
});

test("mobile bottom bar never covers the page end", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile only");
  await open(page);
  await expect(page.locator("#groups")).toBeHidden();
  for (const r of ["start", "uebungen", "fortschritt"]) {
    await go(page, r);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(150);
    const footer = await page.locator("footer").boundingBox();
    const bar = await page.locator("#bnav").boundingBox();
    expect(footer.y + footer.height).toBeLessThanOrEqual(bar.y + 1);
  }
});

test("continue card follows dark mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page);
  const bg = await page.locator(".cont").evaluate(e => getComputedStyle(e).backgroundColor);
  expect(bg).not.toBe("rgb(255, 255, 255)");
});

test("progress counts mastery, not attempts", async ({ page }) => {
  await open(page);
  const ex = await page.evaluate(() => Object.fromEntries(NW.ch[1].exercises.map(e => ["1-" + e.id, 30])));
  await page.evaluate(ex => { const s = JSON.parse(localStorage.getItem("nwb1-v1")); s.ex = ex; s.gv = { 1: 1 }; s.ch = 1; localStorage.setItem("nwb1-v1", JSON.stringify(s)); }, ex);
  await page.reload(); await go(page, "uebungen");
  await expect(page.locator("#cpath .ps").filter({ hasText: "Übungen" })).not.toHaveClass(/\bok\b/);
  await expect(page.locator("#cpath .ps").filter({ hasText: "Grammatik" })).not.toHaveClass(/\bok\b/);
});

test("finishing chapter 12 offers a book review, not 'go to chapter 12'", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const c = NW.ch[12], s = JSON.parse(localStorage.getItem("nwb1-v1"));
    s.ch = 12; s.st = {}; s.ex = {}; s.lis = {}; s.rd = {};
    c.vocab.forEach((_, i) => s.st["12-" + i] = 3);
    c.exercises.forEach(e => s.ex["12-" + e.id] = 100);
    c.listen.forEach(L => s.lis["12-" + L.id] = 100);
    (c.reading || []).forEach(r => s.rd["12-" + r.id] = 100);
    s.wr = { 12: 0.9 }; s.dg = { 12: 90 }; s.gv = { 12: 1 };
    localStorage.setItem("nwb1-v1", JSON.stringify(s));
  });
  await page.reload();
  await expect(page.locator(".cont")).toContainText("finished the last chapter");
  await expect(page.locator(".cont")).not.toContainText("Go to Kapitel 12");
});

test("wrong answers show the correct answer and an AI explain button", async ({ page }) => {
  await open(page);
  await go(page, "uebungen");
  await page.locator('[data-x="chk"]').click();
  await expect(page.locator(".fixsol, .opt button.ok, .sol:not(.hide), select.no").first()).toBeVisible();
  await expect(page.locator("[data-aix]")).toBeVisible();
});

test("onboarding traps keyboard focus and closes with Escape", async ({ page }) => {
  await open(page, { onboarding: true });
  await expect(page.locator(".ovl")).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement.closest(".ovl"))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.locator(".ovl")).toHaveCount(0);
});

test.describe("KI-Tutor with a simulated Worker", () => {
  test("shows an answer", async ({ page }) => {
    await page.route("**/chat", r => r.fulfill({ json: { text: "**als** = einmal in der Vergangenheit.", remaining: 39 } }));
    await open(page, { hash: "tutor" });
    await page.fill("#tin", "Wann benutze ich als?");
    await page.click("#tsend");
    await expect(page.locator("#tlog .tm.m").last()).toContainText("einmal in der Vergangenheit");
  });
  test("quota error shows a message and Try again works", async ({ page }) => {
    let n = 0;
    await page.route("**/chat", r => (n++ === 0)
      ? r.fulfill({ status: 429, json: { error: "gemini_quota", message: "The free Gemini quota is used up for now." } })
      : r.fulfill({ json: { text: "Jetzt klappt es." } }));
    await open(page, { hash: "tutor" });
    await page.fill("#tin", "Hallo");
    await page.click("#tsend");
    await expect(page.locator("#tlog .tm.e")).toContainText("quota");
    await page.click("[data-rt]");
    await expect(page.locator("#tlog .tm.m").last()).toContainText("Jetzt klappt es");
  });
  test("network failure is reported", async ({ page }) => {
    await page.route("**/chat", r => r.abort("failed"));
    await open(page, { hash: "tutor" });
    await page.fill("#tin", "Hallo");
    await page.click("#tsend");
    await expect(page.locator("#tlog .tm.e")).toContainText("No connection");
  });
});

test("book viewer opens the learner's own PDF locally and jumps to chapter pages", async ({ page, browser }) => {
  // build a small 30-page test PDF (never a real textbook)
  const gen = await browser.newPage();
  await gen.setContent(Array.from({ length: 30 }, (_, i) => `<div style="page-break-after:always;font:40px sans-serif">PDF-Seite ${i + 1}</div>`).join(""));
  const pdf = await gen.pdf({ format: "A4" });
  await gen.close();
  await open(page, { hash: "grammatik" });
  await page.click("#bookbtn");
  await expect(page.locator("#book")).toBeVisible();
  await page.locator("#bkfile").setInputFiles({ name: "test.pdf", mimeType: "application/pdf", buffer: pdf });
  await expect(page.locator("#bkbody canvas")).toBeVisible({ timeout: 30_000 });
  const p0 = Number(await page.inputValue("#bkpg"));
  await page.click("#bknext");
  await expect(page.locator("#bkpg")).toHaveValue(String(p0 + 1));
  await page.click("[data-bk='kb']");
  await expect(page.locator("#bkfile")).toBeVisible(); // Kursbuch not chosen yet: asks for its own file
});

test("Sprechen has a third level and each item appears once", async ({ page, isMobile }) => {
  await open(page, { hash: "sprechen" });
  await expect(page.locator("#subsub a")).toHaveText(["Sprechaufgaben", "Dialogtraining", "Aussprache"]);
  await page.click("#subsub a:has-text('Dialogtraining')");
  await expect(page.locator("#subnav a.on")).toHaveText("Sprechen");
  await expect(page.locator("#subsub a.on")).toHaveText("Dialogtraining");
  const groups = isMobile ? "#bnav a" : "#groups a";
  await page.locator(groups).filter({ hasText: "Werkzeuge" }).click();
  await expect(page.locator("#subnav a")).toHaveText(["KI-Tutor", "Satzlabor", "Dari-Hilfe"]);
  // the chapter path is a tracker: no repeated menu links, only one "Weiter" link
  await page.locator(groups).filter({ hasText: "Lernen" }).click();
  expect(await page.locator("#cpath a").count()).toBeLessThanOrEqual(1);
});

test("switching main groups returns to the page you were on", async ({ page, isMobile }) => {
  await open(page);
  const groups = isMobile ? "#bnav a" : "#groups a";
  await page.locator(groups).filter({ hasText: "Lernen" }).click();
  await page.click("#subnav a:has-text('Grammatik')");
  await page.locator(groups).filter({ hasText: "Üben" }).click();
  await page.click("#subnav a:has-text('Sprechen')");
  await page.click("#subsub a:has-text('Aussprache')");
  await page.locator(groups).filter({ hasText: "Lernen" }).click();
  await expect(page).toHaveURL(/#grammatik$/);
  await page.locator(groups).filter({ hasText: "Üben" }).click();
  await expect(page).toHaveURL(/#aussprache$/);
});
