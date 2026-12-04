import { ASK_RUNS, buildAskRequest, validateAskAnswer } from "./raf-os-ask"
import { buildGeminiRequest, geminiText, requestGeminiWith } from "./raf-os-gemini"
import type { ProviderConfig } from "./raf-os-routing"
import { RafHttpError, requestResponses, responseText } from "./raf-os-server"

function readAnswer({ text, model }: { text: string; model: string }) {
  try {
    return { answer: validateAskAnswer(JSON.parse(text)), model }
  } catch {
    throw new RafHttpError("The answer did not pass its checks.", 502, undefined, {
      providerStatus: 200,
      providerCode: "ANSWER_CONTRACT_FAILED",
      providerParameter: "contract",
    })
  }
}

/** The same question, the same model, ASK_RUNS times at once. A run that fails counts as failed, not as a vote. */
export async function replayQuestion(config: ProviderConfig, question: string, signal: AbortSignal) {
  const request = buildAskRequest(question, config.model)
  const once = () =>
    config.provider === "gemini"
      ? requestGeminiWith(buildGeminiRequest(request, config.model), config.apiKey, signal, (value) => readAnswer(geminiText(value)))
      : requestResponses(request, config.apiKey, signal, (value) => readAnswer(responseText(value)))
  const settled = await Promise.allSettled(Array.from({ length: ASK_RUNS }, once))
  const first = settled.find(
    (entry): entry is PromiseFulfilledResult<ReturnType<typeof readAnswer>> => entry.status === "fulfilled",
  )
  if (!first) throw (settled[0] as PromiseRejectedResult).reason
  return {
    results: settled.map((entry) => (entry.status === "fulfilled" ? entry.value.answer : null)),
    model: first.value.model,
  }
}

/** Provider and usage errors, reworded for a question rather than a pitch. */
export function askFailure(error: RafHttpError) {
  const say = (message: string) => new RafHttpError(message, error.status, error.retryAfter)
  switch (error.status) {
    case 400:
    case 403:
    case 413:
    case 415:
      return error
    case 408:
    case 504:
      return say("RAF OS ran out of time on that one. Please try again.")
    case 422:
      return say("The model wouldn't answer that. Try asking about Raf's work.")
    case 429:
      if (/today/i.test(error.message)) return say("RAF OS has answered all it can for today. Please come back tomorrow.")
      if (/hourly/i.test(error.message)) return say("That's this hour's limit of questions and reviews for this browser. Please try again later.")
      return say("RAF OS is busy. Please try again in a minute.")
    case 502:
      return say("The answers didn't pass their checks. Try asking another way.")
    default:
      return say("RAF OS can't reach its models right now. Please try again later.")
  }
}
