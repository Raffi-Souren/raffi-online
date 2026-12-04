#!/usr/bin/env node
// Run after the test TypeScript build. Every RAF OS request is intercepted;
// fixture reviews are fictional and no material reaches an analysis provider.
import assert from "node:assert/strict"
import fs from "node:fs/promises"
import { createRequire } from "node:module"
import { chromium } from "playwright"
import { PDFDocument } from "pdf-lib"

const require = createRequire(import.meta.url)
const { sampleRunBefore, sampleRunEvidence, sampleRunWording, sampleSubmissionBefore, sampleSubmissionEvidence, sampleSubmissionWording } = require("../.test-build/lib/raf-os-fixtures.js")
const { ASK_POLICY, askFact, replayCheck } = require("../.test-build/lib/raf-os-ask.js")
// A fictional ask reply built with the real replay check: five runs that all rested on the same paper.
const askRuns = Array.from({ length: 5 }, (_, index) => ({ answerable: true, facts: ["paper-dfah-bench"], answer: `Fixture answer ${index + 1}: DFAH-Bench checks whether agents that agree on a decision also agree on the work.` }))
const askReplay = replayCheck(askRuns)
const askReply = (question) => ({
  question,
  answer: askRuns[askReplay.pick].answer,
  answerable: true,
  facts: askRuns[askReplay.pick].facts.map((id) => askFact(id)),
  replay: askReplay,
  cited: { "paper-dfah-bench": askFact("paper-dfah-bench").label },
  model: "fixture-model",
  routing: { provider: "openai", reason: "Intercepted browser test; no provider request.", policy: "fictional-browser-fixture" },
  policy: ASK_POLICY,
  createdAt: new Date(0).toISOString(),
  elapsedMs: 1200,
})
const base = process.env.RAFFI_APP_URL || "http://127.0.0.1:3100"
const out = process.env.RAFFI_QA_OUTPUT_DIR || "/tmp/raffi-raf-os-flow"
await fs.mkdir(out, { recursive: true })
const pdf = await PDFDocument.create()
pdf.addPage().drawText("Fictional test deck. No business or personal data.")
const pdfBytes = Buffer.from(await pdf.save())
const browser = await chromium.launch({ headless: true, ...(process.env.RAFFI_AUDIT_CHROME ? { executablePath: process.env.RAFFI_AUDIT_CHROME } : {}) })

async function downloadText(page, control, name) {
  const received = page.waitForEvent("download")
  await control.click()
  const file = await received
  await file.saveAs(`${out}/${name}`)
  return fs.readFile(`${out}/${name}`, "utf8")
}

try {
  for (const [name, width, height, mobile] of [["desktop", 1366, 768, false], ["phone", 390, 844, true], ["small-phone", 360, 740, true]]) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, acceptDownloads: true })
    const page = await context.newPage()
    const errors = []
    const downloads = []
    const posts = []
    const apiRequests = []
    const askPosts = []
    let askMode = "normal"
    let responseMode = "normal"
    let heldRoute = null
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("download", (file) => downloads.push(file.suggestedFilename()))
    await page.route("**/api/raf-os", async (route) => {
      apiRequests.push(route.request().method())
      if (route.request().method() === "GET") return route.fulfill({ json: { available: true, providers: ["openai", "gemini"], defaultProvider: "openai" } })
      const body = route.request().postDataJSON()
      posts.push(body)
      if (responseMode === "hold") { heldRoute = route; return }
      if (responseMode === "error") return route.fulfill({ status: 503, json: { error: "The review could not complete. Your draft is preserved. Try again." } })
      const fixture = body.action === "compare" ? body.current.text === sampleSubmissionWording.text ? sampleRunWording : sampleRunEvidence : sampleRunBefore
      const sources = body.action === "compare" ? fixture.sources : body.current.text.split(/\n\s*\n/).filter(Boolean).map((text, i) => ({ id: `v2:p${i + 1}`, label: `V2 · paragraph ${i + 1}`, text: text.trim() }))
      return route.fulfill({ json: { ...fixture, sources, routing: { provider: body.provider === "gemini" ? "gemini" : "openai", policy: "fictional-browser-fixture", reason: "Intercepted browser test; no provider request." } } })
    })
    await page.route("**/api/raf-os/ask", async (route) => {
      const body = route.request().postDataJSON()
      askPosts.push(body)
      if (askMode === "limit") return route.fulfill({ status: 429, headers: { "Retry-After": "3600" }, json: { error: "You've reached this hour's limit for questions. Please try again in an hour." } })
      return route.fulfill({ json: askReply(body.question) })
    })
    const terminal = page.locator(".raf-terminal")
    const shell = terminal.locator("[data-shell]")
    const shellInput = terminal.locator("#raf-shell-input")
    const enter = async (text) => {
      await shellInput.fill(text)
      await shellInput.press("Enter")
    }
    // The shell is where RAF OS opens; it answers from the page, and asks only after consent.
    const shellChecks = async () => {
      const before = posts.length
      await enter("help")
      await shell.locator("[data-shell-help]").waitFor()
      await enter("3")
      await shell.locator("[data-shell-work]").waitFor()
      assert.equal(await shell.locator("[data-shell-work] li").count(), 6, "work lists every project")
      await enter("papers")
      await shell.locator("[data-shell-papers]").waitFor()
      await enter("xyzzy")
      await shell.getByText("RAF404E").waitFor()
      await enter("history")
      assert.match(await shell.locator("[data-shell-history]").innerText(), /help[\s\S]*3[\s\S]*papers[\s\S]*xyzzy[\s\S]*history/)
      await shellInput.press("ArrowUp")
      assert.equal(await shellInput.inputValue(), "history", "Up retrieves the last command")
      await shellInput.press("Escape")
      assert.equal(await shellInput.inputValue(), "", "Esc clears the line")
      assert.equal(await terminal.isVisible(), true, "Esc on a typed line closed RAF OS")
      await screenshot("shell-lists")
      // A question waits for consent: no sends nothing, yes sends it once.
      await enter("What is DFAH-Bench?")
      await shell.locator("[data-shell-consent]").waitFor()
      await enter("n")
      await shell.getByText("Not sent.", { exact: true }).last().waitFor()
      assert.equal(askPosts.length, 0, "a declined question was sent")
      await enter("what is DFAH-Bench?")
      await shell.getByRole("button", { name: "Send it (y)" }).click()
      await shell.locator("[data-shell-answer]").waitFor()
      assert.deepEqual(askPosts, [{ question: "what is DFAH-Bench?", consent: true }])
      assert.equal(await shell.locator("[data-shell-replay]").getAttribute("data-shell-replay"), "5/5")
      assert.match(await shell.locator("[data-shell-answer]").innerText(), /5 of 5 runs agreed/)
      assert.match(await shell.locator("[data-shell-answer]").innerText(), /Notes · DFAH-Bench/)
      await screenshot("shell-answer")
      // Consent lasts the session; a limit reads as a warning, not a crash.
      askMode = "limit"
      await enter("ask who is Raf?")
      await shell.getByText("RAF429W").waitFor()
      assert.equal(askPosts.length, 2, "a second question asked for consent again")
      askMode = "normal"
      assert.equal(posts.length, before, "the shell sent a review request")
      const overflow = await shell.locator(".raf-shell-screen").evaluate((element) => element.scrollWidth - element.clientWidth)
      assert.ok(overflow <= 1, `${name}: the shell overflows horizontally`)
    }
    // Launching the review from the menu, as a visitor would.
    const openReview = async () => {
      await shell.locator('[data-shell-option="review"]').click()
      await terminal.getByLabel("Your pitch", { exact: true }).waitFor()
    }
    const command = async (text) => {
      if (!(await terminal.getByLabel("Terminal command").isVisible())) await terminal.getByRole("button", { name: "Commands", exact: true }).click()
      await terminal.getByLabel("Terminal command").fill(text)
      await terminal.getByLabel("Terminal command").press("Enter")
    }
    const version = (number) => number === 1 ? terminal.getByText("Version 1", { exact: true }).waitFor() : page.waitForFunction((n) => document.querySelector('[aria-label="Review version"]')?.selectedOptions[0]?.textContent.trim().startsWith(`Version ${n}`), number)
    const screenshot = async (stage) => page.screenshot({ path: `${out}/${name}-${stage}.png` })
    const settle = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const clearSession = async () => {
      await terminal.getByRole("button", { name: "Privacy", exact: true }).click()
      await terminal.getByRole("button", { name: "Clear session…", exact: true }).click()
      await terminal.getByRole("button", { name: "Clear session", exact: true }).click()
      await terminal.getByLabel("Your pitch", { exact: true }).waitFor()
    }
    const assertEmptySession = async () => {
      assert.equal(await terminal.getByLabel("Your pitch", { exact: true }).inputValue(), "", "cleared or reloaded pitch returned")
      assert.equal(await terminal.getByRole("button", { name: "Remove deck", exact: true }).count(), 0, "cleared or reloaded PDF returned")
      assert.equal(await terminal.getByLabel("Review version").count(), 0, "review history survived session reset")
      assert.equal(await terminal.getByRole("button", { name: "Export review as Markdown" }).count(), 0, "review export survived session reset")
      assert.equal(await terminal.getByRole("button", { name: "Back to review", exact: true }).count(), 0)
      assert.equal(await terminal.locator("#raf-consent").isChecked(), false)
      assert.equal(await terminal.getByRole("button", { name: "Analyze pitch", exact: true }).isDisabled(), true)
      assert.equal(await terminal.getByLabel("Terminal command").inputValue(), "", "unsent command survived session reset")
      await terminal.getByText("Options", { exact: true }).click()
      assert.equal(await terminal.getByLabel("Anything the next review should pay attention to?").inputValue(), "", "review question survived session reset")
      assert.equal(await terminal.getByLabel("Provider", { exact: true }).inputValue(), "auto")
      await terminal.getByText("Compare two drafts", { exact: true }).click()
      assert.equal(await terminal.getByLabel("Saved baseline", { exact: false }).count(), 0, "saved baseline survived session reset")
      assert.equal(await terminal.getByLabel("Paste or upload a separate earlier version").isChecked(), false)
      await terminal.getByLabel("Paste or upload a separate earlier version").check()
      assert.equal(await terminal.getByLabel("Earlier pitch", { exact: true }).inputValue(), "", "earlier pitch survived session reset")
      assert.equal(await terminal.getByRole("button", { name: "Remove earlier deck", exact: true }).count(), 0, "earlier PDF survived session reset")
      await terminal.getByLabel("Paste or upload a separate earlier version").uncheck()
      await terminal.getByText("Compare two drafts", { exact: true }).click()
      await terminal.getByText("Options", { exact: true }).click()
    }
    const addPrivateDrafts = async () => {
      await terminal.getByRole("button", { name: "Revise pitch", exact: true }).click()
      await terminal.getByLabel("Your pitch", { exact: true }).fill(sampleSubmissionEvidence.text)
      await terminal.getByLabel("Upload pitch deck").setInputFiles({ name: "fictional-current.pdf", mimeType: "application/pdf", buffer: pdfBytes })
      await terminal.getByRole("button", { name: "Remove deck", exact: true }).waitFor()
      await terminal.getByText("Options", { exact: true }).click()
      await terminal.getByLabel("Anything the next review should pay attention to?").fill("Fictional private question: check the supplied support.")
      await terminal.getByText("Change comparison baseline", { exact: true }).click()
      await terminal.getByLabel("Paste or upload a separate earlier version").check()
      await terminal.getByLabel("Earlier pitch", { exact: true }).fill(sampleSubmissionBefore.text)
      await terminal.getByLabel("Upload earlier deck").setInputFiles({ name: "fictional-earlier.pdf", mimeType: "application/pdf", buffer: pdfBytes })
      await terminal.getByRole("button", { name: "Remove earlier deck", exact: true }).waitFor()
    }
    const checkBounds = async () => {
      const bounds = await terminal.evaluate((element) => {
        const dialog = element.closest('[role="dialog"]')
        const body = element.querySelector(".raf-output")
        const rect = dialog.getBoundingClientRect()
        return { width: rect.width, height: rect.height, right: rect.right, bottom: rect.bottom, overflow: body.scrollWidth - body.clientWidth }
      })
      assert.ok(bounds.right <= width + 1, `${name}: window extends beyond viewport`)
      assert.ok(bounds.bottom <= height - 38, `${name}: window covers taskbar`)
      assert.ok(bounds.overflow <= 1, `${name}: main reading region overflows horizontally`)
      return bounds
    }
    try {
      await page.goto(`${base}/?app=startup`, { waitUntil: "domcontentloaded" })
      await shell.waitFor()
      await page.waitForFunction(() => document.querySelector('[role="dialog"][aria-label="RAF OS TERMINAL"]')?.contains(document.activeElement))
      if (mobile) assert.notEqual(await page.evaluate(() => document.activeElement?.id), "raf-shell-input", "opening on a phone should not force its keyboard")
      else await page.waitForFunction(() => document.activeElement?.id === "raf-shell-input")
      await screenshot("shell")
      await shellChecks()
      // Menu to review and back keeps the shell's screen; F3 and /menu both return.
      await openReview()
      if (mobile) assert.notEqual(await page.evaluate(() => document.activeElement?.id), "raf-pitch", "opening the review on a phone should not force its keyboard")
      else await page.waitForFunction(() => document.activeElement?.id === "raf-pitch")
      await command("/menu")
      await shell.waitFor()
      assert.equal(await shell.locator("[data-shell-answer]").count(), 1, "going back to the menu lost the shell's screen")
      if (!mobile) await page.waitForFunction(() => document.activeElement?.id === "raf-shell-input")
      await openReview()
      if (!mobile) {
        await page.waitForFunction(() => document.activeElement?.id === "raf-pitch")
        await page.keyboard.press("F3")
        await shell.waitFor()
        await openReview()
        await page.waitForFunction(() => document.activeElement?.id === "raf-pitch")
      }
      assert.equal(await terminal.getByRole("button", { name: "Analyze pitch", exact: true }).isDisabled(), true)
      const initial = await checkBounds()
      if (!mobile) { assert.ok(initial.width <= 860); assert.ok(initial.height < 650, `initial terminal is not compact: ${initial.height}`) }
      await screenshot("empty")
      // Commands retain the same input and permission checks as the main action.
      await command("/analyze")
      assert.match(await terminal.getByRole("alert").innerText(), /Paste your idea|attach a PDF/)
      assert.equal(posts.length, 0)
      await terminal.getByRole("button", { name: "Try an example" }).click()
      assert.match(await terminal.getByLabel("Your pitch", { exact: true }).inputValue(), /Fictional example/)
      await screenshot("example")
      await terminal.getByLabel("Upload pitch deck").setInputFiles({ name: "fictional-test.pdf", mimeType: "application/pdf", buffer: pdfBytes })
      await terminal.getByRole("button", { name: "Remove deck", exact: true }).waitFor()
      assert.equal(posts.length, 0, "attaching a PDF must not submit it")
      await terminal.getByRole("button", { name: "Remove deck", exact: true }).click()
      await terminal.getByLabel("Your pitch", { exact: true }).fill(sampleSubmissionBefore.text)
      await terminal.getByRole("button", { name: "Try an example" }).click()
      assert.equal(await terminal.getByLabel("Your pitch", { exact: true }).inputValue(), sampleSubmissionBefore.text, "example overwrote an existing draft")
      await command("/analyze")
      assert.match(await terminal.getByRole("alert").innerText(), /Allow the selected provider/)
      assert.equal(posts.length, 0)
      const beforePrivacy = apiRequests.length
      await terminal.getByRole("button", { name: "Privacy", exact: true }).click()
      await terminal.getByRole("heading", { name: "Privacy", exact: true }).waitFor()
      assert.equal(await terminal.getByRole("heading", { name: "How the review works", exact: true }).count(), 0, "Privacy opened the full help/rubric")
      await terminal.locator(".raf-output").evaluate((element) => element.scrollTo({ top: 0 }))
      await screenshot("privacy")
      await terminal.getByText("Processing and site data", { exact: true }).click()
      assert.match(await terminal.innerText(), /pitch, PDFs, earlier versions and review questions/)
      await terminal.getByText("AI provider terms", { exact: true }).click()
      assert.equal(await terminal.getByRole("link", { name: "OpenAI data controls", exact: true }).getAttribute("href"), "https://developers.openai.com/api/docs/guides/your-data")
      assert.equal(await terminal.getByRole("link", { name: "Gemini terms", exact: true }).getAttribute("href"), "https://ai.google.dev/gemini-api/terms")
      await checkBounds()
      await screenshot("privacy-details")
      assert.equal(apiRequests.length, beforePrivacy, "reading Privacy sent a request")
      await terminal.getByRole("button", { name: "Back", exact: true }).click()
      assert.equal(await terminal.getByLabel("Your pitch", { exact: true }).inputValue(), sampleSubmissionBefore.text)
      await terminal.getByRole("button", { name: "Help", exact: true }).click()
      await terminal.getByRole("button", { name: "Privacy", exact: true }).click()
      await terminal.getByRole("button", { name: "Back", exact: true }).click()
      await terminal.getByRole("heading", { name: "How the review works", exact: true }).waitFor()
      await terminal.getByRole("button", { name: "Back", exact: true }).click()
      assert.equal(await terminal.getByLabel("Your pitch", { exact: true }).inputValue(), sampleSubmissionBefore.text)
      assert.equal(apiRequests.length, beforePrivacy, "Help/Privacy navigation sent a request")
      assert.equal(await terminal.getByLabel("Your pitch", { exact: true }).getAttribute("autocomplete"), "off")
      assert.equal(await terminal.getByRole("checkbox", { name: "Use OpenAI or Google Gemini to review my submission.", exact: true }).isChecked(), false)
      await terminal.locator("#raf-consent").check()
      responseMode = "hold"
      const initialRequest = page.waitForRequest((request) => request.url().endsWith("/api/raf-os") && request.method() === "POST")
      await terminal.getByRole("button", { name: "Analyze pitch", exact: true }).focus()
      await page.keyboard.press("Enter")
      await initialRequest
      await command("/analyze")
      assert.equal(posts.length, 1, "busy commands sent a duplicate request")
      await page.getByRole("button", { name: "Start menu", exact: true }).click()
      await page.getByRole("menuitem", { name: "Notes", exact: true }).click()
      await page.waitForFunction(() => document.querySelector('[data-window-id="notes"]')?.contains(document.activeElement))
      responseMode = "normal"
      await heldRoute.fulfill({ json: sampleRunBefore })
      heldRoute = null
      await version(1)
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      assert.equal(await page.evaluate(() => document.querySelector('[data-window-id="notes"]')?.contains(document.activeElement)), true, "a background review stole keyboard focus from Notes")
      await page.locator('[data-window-task="startup"]').click()
      await page.waitForFunction(() => document.activeElement?.textContent === "The take")
      await page.locator('[data-window-task="notes"]').click()
      await page.locator('[data-window-id="notes"]').getByRole("button", { name: "Close window", exact: true }).click()
      await page.waitForFunction(() => document.querySelector('[data-window-id="startup"]')?.contains(document.activeElement))
      assert.equal(posts[0].action, "analyze")
      assert.equal(posts[0].provider, "auto")
      assert.deepEqual(posts[0].current, sampleSubmissionBefore)
      await checkBounds()
      await screenshot("review")
      const demand = terminal.locator("article").filter({ has: page.getByRole("heading", { name: "Demand and workflow fit", exact: true }) }).first()
      await demand.locator("summary").click()
      await screenshot("evidence")
      const beforeTools = posts.length
      await terminal.getByText("Full review", { exact: true }).click()
      await terminal.getByText("Pilot plan", { exact: true }).click()
      assert.match(await terminal.innerText(), /Proposed decision rule, not a result/)
      await command("/pilot")
      await page.waitForFunction(() => document.activeElement?.textContent === "Pilot plan")
      await command("/valueprop")
      await page.waitForFunction(() => document.activeElement?.textContent === "Value proposition")
      assert.equal(posts.length, beforeTools, "opening a saved pilot/value proposition sent another request")
      await terminal.getByText("Full review", { exact: true }).click()
      if (await terminal.getByLabel("Terminal command").isVisible()) await terminal.getByRole("button", { name: "Commands", exact: true }).click()
      await demand.getByRole("button", { name: "Challenge this finding" }).click()
      await page.waitForFunction(() => document.activeElement?.id === "raf-follow-up")
      const question = "The text says no paid pilot. Separate the specific buyer from willingness to pay."
      await terminal.getByLabel("What should the review reconsider?").fill(question)
      await terminal.getByRole("button", { name: "Recheck this finding" }).click()
      await version(2)
      assert.deepEqual(posts[1].current, sampleSubmissionBefore)
      assert.match(posts[1].challenge, /Demand and workflow fit/)
      assert.match(posts[1].challenge, /Separate the specific buyer/)
      assert.match(await terminal.innerText(), /Rechecked from version 1/)
      assert.match(await terminal.innerText(), /You asked:/)
      await terminal.getByRole("button", { name: "Revise pitch", exact: true }).click()
      await page.waitForFunction(() => document.activeElement?.id === "raf-pitch")
      assert.equal(await terminal.getByLabel("Your pitch", { exact: true }).inputValue(), sampleSubmissionBefore.text)
      await terminal.getByLabel("Your pitch", { exact: true }).fill(sampleSubmissionEvidence.text)
      await screenshot("revision")
      await terminal.getByRole("button", { name: "Compare revision", exact: true }).click()
      await version(3)
      assert.deepEqual(posts[2].previous, sampleSubmissionBefore)
      assert.equal(posts[2].challenge, question)
      await terminal.getByRole("heading", { name: "Mixed changes", exact: true }).waitFor()
      assert.match(await terminal.innerText(), /Added support: 1/)
      assert.match(await terminal.innerText(), /What is still unknown/)
      await terminal.locator("summary").filter({ hasText: "Limited payment support" }).click()
      await screenshot("comparison")
      const markdown = await downloadText(page, terminal.getByRole("button", { name: "Export review as Markdown" }), `${name}-review.md`)
      assert.match(markdown, /two paid pilots/)
      assert.match(markdown, /Review conversation/)
      assert.match(markdown, /Separate the specific buyer/)
      await terminal.locator("summary").filter({ hasText: "Review record" }).click()
      const record = JSON.parse(await downloadText(page, terminal.getByRole("button", { name: "Export evidence record (JSON)" }), `${name}-record.json`))
      assert.equal(record.followUp.sourceVersion, 2)
      assert.equal(record.followUp.question, question)
      assert.equal(record.changeCounts.support_added, 1)
      assert.ok(record.sources.some((source) => source.id.startsWith("v1:")))
      assert.ok(record.sources.some((source) => source.id.startsWith("v2:")))
      // Selecting an older reviewed version establishes that version as the baseline.
      const firstVersion = await terminal.getByLabel("Review version").locator("option").first().getAttribute("value")
      await terminal.getByLabel("Review version").selectOption(firstVersion)
      await terminal.getByRole("button", { name: "Revise pitch", exact: true }).click()
      assert.equal(await terminal.getByLabel("Your pitch", { exact: true }).inputValue(), sampleSubmissionBefore.text)
      await terminal.getByLabel("Your pitch", { exact: true }).fill(sampleSubmissionWording.text)
      await terminal.getByRole("button", { name: "Compare revision", exact: true }).click()
      await version(4)
      await terminal.getByRole("heading", { name: "Wording only", exact: true }).waitFor()
      assert.match(await terminal.innerText(), /Added support: 0/)
      assert.match(await terminal.innerText(), /Wording changes: 1/)
      await terminal.getByRole("button", { name: "Revise pitch", exact: true }).click()
      const changedDraft = sampleSubmissionWording.text + "\n\nNext test: observe another parts handoff."
      await terminal.getByLabel("Your pitch", { exact: true }).fill(changedDraft)
      const beforeFresh = posts.length
      await command("/pilot")
      assert.equal(posts.length, beforeFresh, "changed-draft /pilot must explain before sending")
      assert.match(await terminal.getByRole("status").innerText(), /fresh review/)
      await terminal.getByText("Options", { exact: true }).click()
      await terminal.getByLabel("Provider", { exact: true }).selectOption("gemini")
      assert.equal(await terminal.getByRole("checkbox", { name: "Use Google Gemini to review my submission.", exact: true }).isChecked(), false)
      assert.equal(await terminal.locator("#raf-consent").isChecked(), false, "provider change kept consent to a different recipient")
      assert.equal(await terminal.getByRole("button", { name: "Analyze pitch", exact: true }).isDisabled(), true)
      await terminal.locator("#raf-consent").check()
      responseMode = "hold"
      const pending = page.waitForRequest((request) => request.url().endsWith("/api/raf-os") && request.method() === "POST")
      await terminal.getByRole("button", { name: "Analyze pitch", exact: true }).click()
      await pending
      assert.equal(posts.at(-1).provider, "gemini")
      assert.equal(posts.at(-1).action, "pilot")
      await page.locator('[data-window-id="startup"]').getByRole("button", { name: "Minimize RAF OS TERMINAL", exact: true }).click()
      await terminal.waitFor({ state: "hidden" })
      await page.locator('[data-window-task="startup"]').click()
      await terminal.getByRole("button", { name: "Cancel request", exact: true }).waitFor()
      assert.equal(await terminal.getByLabel("Your pitch", { exact: true }).inputValue(), changedDraft, "minimize lost the in-progress draft")
      const failed = page.waitForEvent("requestfailed", { predicate: (request) => request.url().endsWith("/api/raf-os") })
      await terminal.getByRole("button", { name: "Cancel request", exact: true }).click()
      await failed
      await heldRoute.abort().catch(() => {})
      heldRoute = null
      assert.equal(await terminal.getByLabel("Your pitch", { exact: true }).inputValue(), changedDraft)
      assert.equal(await terminal.getByLabel("Review version").locator("option").count(), 4)
      responseMode = "error"
      await terminal.getByRole("button", { name: "Analyze pitch", exact: true }).click()
      await terminal.getByRole("alert").filter({ hasText: "Your draft is preserved" }).waitFor()
      assert.equal(await terminal.getByLabel("Your pitch", { exact: true }).inputValue(), changedDraft)
      await screenshot("recoverable-error")
      await checkBounds()
      responseMode = "normal"
      await terminal.getByRole("button", { name: "Analyze pitch", exact: true }).click()
      await version(5)
      await page.waitForFunction(() => document.activeElement?.textContent === "Pilot plan")
      assert.equal(posts.at(-1).current.text, changedDraft, "retry lost the preserved input")

      // An export already hashing the submission must also respect Clear.
      await page.evaluate(() => {
        window.__rafOriginalDigest = crypto.subtle.digest.bind(crypto.subtle)
        crypto.subtle.digest = (...args) => new Promise((resolve, reject) => {
          window.__rafReleaseDigest = () => window.__rafOriginalDigest(...args).then(resolve, reject)
        })
      })
      await terminal.locator("summary").filter({ hasText: "Review record" }).click()
      const beforeLateExport = downloads.length
      await terminal.getByRole("button", { name: "Export evidence record (JSON)" }).click()
      await page.waitForFunction(() => typeof window.__rafReleaseDigest === "function")

      // Clear cancels a network request and removes both drafts, PDFs, history,
      // comparison baselines and questions. Opening Privacy itself sends nothing.
      await addPrivateDrafts()
      const beforePopulatedPrivacy = apiRequests.length
      await terminal.getByRole("button", { name: "Help", exact: true }).click()
      await terminal.getByRole("button", { name: "Privacy", exact: true }).click()
      await terminal.getByRole("button", { name: "Back", exact: true }).click()
      await terminal.getByRole("button", { name: "Back", exact: true }).click()
      await terminal.getByText("Options", { exact: true }).click()
      await terminal.getByText("Change comparison baseline", { exact: true }).click()
      assert.equal(await terminal.getByLabel("Earlier pitch", { exact: true }).inputValue(), sampleSubmissionBefore.text)
      assert.equal(await terminal.getByRole("button", { name: "Remove earlier deck", exact: true }).count(), 1)
      assert.equal(await terminal.getByRole("button", { name: "Remove deck", exact: true }).count(), 1)
      assert.match(await terminal.getByLabel("Anything the next review should pay attention to?").inputValue(), /Fictional private question/)
      assert.equal(apiRequests.length, beforePopulatedPrivacy)
      if (!(await terminal.getByLabel("Terminal command").isVisible())) await terminal.getByRole("button", { name: "Commands", exact: true }).click()
      await terminal.getByLabel("Terminal command").fill("fictional unsent command")
      responseMode = "hold"
      const clearingRequest = page.waitForRequest((request) => request.url().endsWith("/api/raf-os") && request.method() === "POST")
      await terminal.getByRole("button", { name: "Compare revision", exact: true }).click()
      await clearingRequest
      const beforeClear = apiRequests.length
      await terminal.getByRole("button", { name: "Privacy", exact: true }).click()
      await terminal.getByRole("button", { name: "Clear session…", exact: true }).click()
      await terminal.getByRole("button", { name: "Keep session", exact: true }).click()
      assert.equal(await terminal.getByRole("button", { name: "Cancel", exact: true }).isVisible(), true, "declining Clear cancelled the request")
      await terminal.getByRole("button", { name: "Back", exact: true }).click()
      assert.equal(await terminal.getByLabel("Earlier pitch", { exact: true }).inputValue(), sampleSubmissionBefore.text)
      const clearedRequest = page.waitForEvent("requestfailed", { predicate: (request) => request.url().endsWith("/api/raf-os") })
      await clearSession()
      await clearedRequest
      await heldRoute.fulfill({ json: sampleRunEvidence }).catch(() => {})
      heldRoute = null
      await page.evaluate(async () => {
        crypto.subtle.digest = window.__rafOriginalDigest
        await window.__rafReleaseDigest()
        delete window.__rafOriginalDigest
        delete window.__rafReleaseDigest
      })
      await settle()
      assert.equal(apiRequests.length, beforeClear, "Privacy or Clear submitted material")
      await assertEmptySession()
      await terminal.locator(".raf-output").evaluate((element) => element.scrollTo({ top: 0 }))
      await screenshot("cleared")
      assert.equal(downloads.length, beforeLateExport, "a pending export downloaded pitch data after Clear")
      assert.match(await fs.readFile(`${out}/${name}-review.md`, "utf8"), /Review conversation/, "Clear removed an exported file")

      // Let fetch finish, but hold JSON parsing until after Clear. This simulates
      // a late continuation even when cancellation cannot stop an arriving body.
      responseMode = "normal"
      await page.evaluate(() => {
        window.__rafOriginalFetch = window.fetch
        window.fetch = async (...args) => {
          const response = await window.__rafOriginalFetch(...args)
          if (String(args[0]).endsWith("/api/raf-os") && args[1]?.method === "POST") {
            const read = response.json.bind(response)
            response.json = async () => {
              const body = await read()
              await new Promise((resolve) => { window.__rafReleaseReview = resolve })
              return body
            }
          }
          return response
        }
      })
      await terminal.getByLabel("Your pitch", { exact: true }).fill(sampleSubmissionBefore.text)
      await terminal.locator("#raf-consent").check()
      await terminal.getByRole("button", { name: "Analyze pitch", exact: true }).click()
      await page.waitForFunction(() => typeof window.__rafReleaseReview === "function")
      await clearSession()
      await page.evaluate(() => {
        window.fetch = window.__rafOriginalFetch
        window.__rafReleaseReview()
        delete window.__rafOriginalFetch
        delete window.__rafReleaseReview
      })
      await settle()
      await assertEmptySession()

      // A local FileReader finishing after Clear must not restore its PDF.
      await page.evaluate(() => {
        window.__rafOriginalFileRead = FileReader.prototype.readAsDataURL
        window.__rafPendingFileReads = []
        FileReader.prototype.readAsDataURL = function (file) {
          window.__rafPendingFileReads.push(() => new Promise((resolve) => {
            this.addEventListener("loadend", resolve, { once: true })
            window.__rafOriginalFileRead.call(this, file)
          }))
        }
      })
      const beforeFile = apiRequests.length
      await terminal.getByLabel("Upload pitch deck").setInputFiles({ name: "fictional-late.pdf", mimeType: "application/pdf", buffer: pdfBytes })
      await terminal.getByRole("status").filter({ hasText: "Reading your PDF" }).waitFor()
      await clearSession()
      await page.evaluate(async () => {
        FileReader.prototype.readAsDataURL = window.__rafOriginalFileRead
        await Promise.all(window.__rafPendingFileReads.map((finish) => finish()))
        delete window.__rafOriginalFileRead
        delete window.__rafPendingFileReads
      })
      await settle()
      await assertEmptySession()
      assert.equal(apiRequests.length, beforeFile, "reading or clearing a local PDF sent a request")

      // Reload with real app state present: saved review, current/earlier drafts,
      // PDFs and questions. No app-controlled submission state should persist.
      await terminal.getByLabel("Your pitch", { exact: true }).fill(sampleSubmissionBefore.text)
      await terminal.locator("#raf-consent").check()
      await terminal.getByRole("button", { name: "Analyze pitch", exact: true }).click()
      await version(1)
      await addPrivateDrafts()
      assert.equal(await page.evaluate((sampleText) => [localStorage, sessionStorage].some((storage) => Object.values(storage).some((value) => value.includes(sampleText))), sampleSubmissionEvidence.text), false, "pitch was written to browser storage")
      const beforeReload = posts.length
      await page.reload({ waitUntil: "domcontentloaded" })
      await shell.waitFor()
      assert.equal(await shell.locator("[data-shell-answer], [data-shell-echo]").count(), 0, "the shell's screen survived a reload")
      await openReview()
      await assertEmptySession()
      assert.equal(posts.length, beforeReload, "reload resubmitted a pitch")
      if (!mobile) {
        // Advanced users can compare two supplied drafts without buying an initial review.
        const beforeManual = posts.length
        await terminal.getByLabel("Your pitch", { exact: true }).fill(sampleSubmissionEvidence.text)
        await terminal.getByText("Options", { exact: true }).click()
        await terminal.getByText("Compare two drafts", { exact: true }).click()
        await terminal.getByLabel("Paste or upload a separate earlier version").check()
        await terminal.getByLabel("Earlier pitch", { exact: true }).fill(sampleSubmissionBefore.text)
        await terminal.locator("#raf-consent").check()
        await terminal.getByRole("button", { name: "Compare revision", exact: true }).click()
        await version(1)
        await terminal.getByRole("heading", { name: "Mixed changes", exact: true }).waitFor()
        assert.equal(posts.length, beforeManual + 1)
        assert.equal(posts.at(-1).action, "compare")
        assert.deepEqual(posts.at(-1).previous, sampleSubmissionBefore)
      }
      assert.deepEqual(errors, [], `${name} runtime errors`)
      console.info(`RAF OS ${name}: shell commands, history, ask consent and replay check, menu round trips, consent, Privacy, PDF, review, evidence, zero-request details, challenge, revision, comparison, exports, routing, cancellation, recovery, Clear/late-response/upload races and reload passed`)
    } catch (error) {
      await screenshot("failure").catch(() => {})
      throw error
    } finally {
      await context.close()
    }
  }
} finally {
  await browser.close()
}
