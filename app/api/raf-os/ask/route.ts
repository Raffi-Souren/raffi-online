import { NextResponse } from "next/server"
import { ASK_POLICY, askFact, parseAskRequest, replayCheck, type AskFact, type AskResult } from "@/lib/raf-os-ask"
import { askFailure, replayQuestion } from "@/lib/raf-os-ask-server"
import {
  dailyBudget,
  isSameOrigin,
  RAF_LIMITS,
  RafHttpError,
  readBoundedJson,
  readSession,
  releaseUsage,
  reserveUsage,
  usageIdentity,
} from "@/lib/raf-os-server"
import { configuredProviders, routingPlan, runRoutedReview } from "@/lib/raf-os-routing"
import { attachSession, RAF_HEADERS as headers, rafAvailable, rafSessionSecret } from "@/lib/raf-os-route"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

export async function POST(request: Request) {
  if (!isSameOrigin(request))
    return NextResponse.json({ error: "Open RAF OS on this site to ask it something." }, { status: 403, headers })
  if (!rafAvailable())
    return NextResponse.json({ error: "RAF OS can't answer questions right now. Please try again later." }, { status: 503, headers })
  const secret = rafSessionSecret()
  const databaseUrl = process.env.DATABASE_URL!.trim()
  const session = readSession(request.headers.get("cookie"), secret)
  const controller = new AbortController()
  const abort = () => controller.abort()
  request.signal.addEventListener("abort", abort, { once: true })
  if (request.signal.aborted) abort()
  const started = Date.now()
  const deadline = started + RAF_LIMITS.timeoutMs
  const timer = setTimeout(abort, RAF_LIMITS.timeoutMs)
  let reservation: string | null = null
  try {
    const cap = dailyBudget()
    const raw = await readBoundedJson(request, controller.signal)
    let question: string
    try {
      question = parseAskRequest(raw).question
    } catch {
      throw new RafHttpError("Ask a question of 2 to 280 characters, after agreeing to send it.", 400)
    }
    const providers = configuredProviders()
    if (!providers.length) throw new RafHttpError("RAF OS can't answer questions right now.", 503)
    // The visitor agreed to both providers; the configured primary goes first.
    const plan = routingPlan({ provider: "auto", allowGoogle: true }, providers)
    reservation = await reserveUsage(databaseUrl, usageIdentity(request, session.id, secret), cap, controller.signal)
    if (controller.signal.aborted) throw new RafHttpError("The question timed out.", 504)
    const replayed = await runRoutedReview(
      plan,
      (config) => replayQuestion(config, question, controller.signal),
      controller.signal,
      deadline,
    )
    const replay = replayCheck(replayed.results)
    const shown = replayed.results[replay.pick]!
    const result: AskResult = {
      question,
      answer: shown.answer,
      answerable: shown.answerable,
      facts: shown.facts.map((id) => askFact(id)).filter((fact): fact is AskFact => Boolean(fact)),
      replay,
      model: replayed.model,
      routing: replayed.routing,
      cited: Object.fromEntries(replay.groups.flatMap((group) => group.facts).map((id) => [id, askFact(id)?.label ?? id])),
      policy: ASK_POLICY,
      createdAt: new Date().toISOString(),
      elapsedMs: Date.now() - started,
    }
    return attachSession(NextResponse.json(result, { headers }), session)
  } catch (error) {
    const failure = controller.signal.aborted
      ? new RafHttpError("RAF OS ran out of time on that one. Please try again.", 504)
      : error instanceof RafHttpError
        ? askFailure(error)
        : new RafHttpError("RAF OS couldn't answer just now. Please try again later.", 503)
    return attachSession(
      NextResponse.json(
        { error: failure.message },
        {
          status: failure.status,
          headers: { ...headers, ...(failure.retryAfter ? { "Retry-After": String(failure.retryAfter) } : {}) },
        },
      ),
      session,
    )
  } finally {
    clearTimeout(timer)
    request.signal.removeEventListener("abort", abort)
    if (reservation) await releaseUsage(databaseUrl, reservation)
  }
}
