import { z } from "zod/v3"
import { validateCritique, type Source } from "./raf-os"
import { RAF_LIMITS, RafHttpError, reviewValidationFailure, type buildModelRequest } from "./raf-os-server"

export const DEFAULT_GEMINI_MODEL = "gemini-3.7-flash"
const pdfPrefix = "data:application/pdf;base64,"
const modelName = /^gemini-[a-z0-9][a-z0-9.-]{0,90}$/i
const schemaKeywords = new Set([
  "$id",
  "$defs",
  "$ref",
  "$anchor",
  "type",
  "format",
  "title",
  "description",
  "enum",
  "items",
  "prefixItems",
  "minimum",
  "maximum",
  "anyOf",
  "oneOf",
  "properties",
  "additionalProperties",
  "required",
])

/** Google's generation schema is a subset; the complete contract still validates every returned review locally. */
export function projectGeminiSchema(schema: unknown): unknown {
  if (schema === null || typeof schema !== "object" || Array.isArray(schema)) return structuredClone(schema)
  const projected: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(schema)) {
    if (!schemaKeywords.has(key)) continue
    if (
      (key === "properties" || key === "$defs") &&
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value)
    ) {
      projected[key] = Object.fromEntries(
        Object.entries(value).map(([name, child]) => [name, projectGeminiSchema(child)]),
      )
    } else if (key === "items" || key === "additionalProperties") {
      projected[key] = projectGeminiSchema(value)
    } else if ((key === "anyOf" || key === "oneOf" || key === "prefixItems") && Array.isArray(value)) {
      projected[key] = value.map(projectGeminiSchema)
    } else {
      projected[key] = structuredClone(value)
    }
  }
  // Nested array bounds make Gemini's constrained decoder reject this otherwise
  // valid review schema. Keep the guidance here and enforce every bound in Zod.
  const bounds = schema as Record<string, unknown>
  if (projected.type === "array" && (typeof bounds.minItems === "number" || typeof bounds.maxItems === "number")) {
    const count =
      bounds.minItems === bounds.maxItems
        ? `Return exactly ${bounds.minItems} items.`
        : [
            typeof bounds.minItems === "number" ? `Return at least ${bounds.minItems} items.` : "",
            typeof bounds.maxItems === "number" ? `Return at most ${bounds.maxItems} items.` : "",
          ]
            .filter(Boolean)
            .join(" ")
    projected.description = [projected.description, count].filter(Boolean).join(" ")
  }
  if (
    projected.properties !== null &&
    typeof projected.properties === "object" &&
    !Array.isArray(projected.properties)
  ) {
    projected.propertyOrdering = Object.keys(projected.properties)
  } else if (projected.type === "object") {
    projected.propertyOrdering = []
  }
  return projected
}

/** The model selects the URL; body is the exact JSON payload committed by the run audit. */
export function buildGeminiRequest(request: ReturnType<typeof buildModelRequest>, model = DEFAULT_GEMINI_MODEL) {
  if (!modelName.test(model)) throw new RafHttpError("The model configuration is unavailable.", 503)
  return {
    model,
    body: {
      // Override project logging so submissions and reviews are not saved to AI Studio logs.
      store: false,
      systemInstruction: { parts: [{ text: request.instructions }] },
      contents: request.input.map((message) => ({
        role: "user" as const,
        parts: message.content.map((part) => {
          if (part.type === "input_text" && "text" in part) return { text: part.text }
          if (part.type === "input_file" && "file_data" in part && part.file_data.startsWith(pdfPrefix)) {
            return { inlineData: { mimeType: "application/pdf", data: part.file_data.slice(pdfPrefix.length) } }
          }
          throw new RafHttpError("The model input could not be prepared.", 400)
        }),
      })),
      generationConfig: {
        maxOutputTokens: Math.min(request.max_output_tokens, 6500),
        thinkingConfig: { thinkingLevel: "LOW" as const, includeThoughts: false },
        responseMimeType: "application/json",
        responseJsonSchema: projectGeminiSchema(request.text.format.schema),
      },
    },
  }
}

const safetyRatings = z.array(z.object({ blocked: z.boolean().optional() })).optional()
const envelopeSchema = z.object({
  modelVersion: z.string().min(1).max(120).optional(),
  error: z.unknown().optional(),
  promptFeedback: z.object({ blockReason: z.string().optional(), safetyRatings }).optional(),
  candidates: z
    .array(
      z.object({
        finishReason: z.string().optional(),
        safetyRatings,
        content: z
          .object({
            role: z.literal("model"),
            parts: z.array(
              z
                .object({
                  text: z.string().optional(),
                  thought: z.boolean().optional(),
                  thoughtSignature: z.string().optional(),
                })
                .strict(),
            ),
          })
          .optional(),
      }),
    )
    .optional(),
})
const blockedReasons = new Set([
  "SAFETY",
  "RECITATION",
  "BLOCKLIST",
  "PROHIBITED_CONTENT",
  "SPII",
  "IMAGE_SAFETY",
  "IMAGE_PROHIBITED_CONTENT",
  "IMAGE_RECITATION",
  "ESCALATION",
])
const refusal = () =>
  new RafHttpError("The model couldn't review this submission. Try a different pitch or remove sensitive details.", 422)
const unreadable = () => new RafHttpError("The model response could not be read. Please try again.", 502)
const interrupted = () => new RafHttpError("The review was interrupted or timed out. Please try again when ready.", 408)
const networkFailure = () =>
  new RafHttpError("The model service is temporarily unavailable. Please try again later.", 503, undefined, {
    providerStatus: 0,
    providerCode: "NETWORK_ERROR",
    providerParameter: "unknown",
  })

/** The JSON text of a finished, unblocked Gemini reply, and the model that wrote it. */
export function geminiText(value: unknown): { text: string; model: string } {
  const parsed = envelopeSchema.safeParse(value)
  if (!parsed.success || parsed.data.error) throw unreadable()
  const { promptFeedback, candidates, modelVersion } = parsed.data
  if (
    (promptFeedback?.blockReason && promptFeedback.blockReason !== "BLOCK_REASON_UNSPECIFIED") ||
    promptFeedback?.safetyRatings?.some((rating) => rating.blocked)
  )
    throw refusal()
  if (candidates?.length !== 1) throw unreadable()
  const candidate = candidates[0]
  if (blockedReasons.has(candidate.finishReason ?? "") || candidate.safetyRatings?.some((rating) => rating.blocked)) {
    throw refusal()
  }
  if (candidate.finishReason !== "STOP") {
    throw new RafHttpError("The model did not complete the review. Try a shorter submission.", 502)
  }
  const parts = candidate.content?.parts.filter((part) => !part.thought)
  if (!modelVersion || !parts?.length || parts.some((part) => typeof part.text !== "string")) throw unreadable()
  return { text: parts.map((part) => part.text).join(""), model: modelVersion }
}

export function parseGeminiResponse(value: unknown, sources: Source[], comparing: boolean) {
  const { text, model } = geminiText(value)
  try {
    return { result: validateCritique(JSON.parse(text), sources, comparing), model }
  } catch (error) {
    throw reviewValidationFailure(error)
  }
}

async function readProviderJson(body: ReadableStream<Uint8Array> | null, limit: number, signal: AbortSignal) {
  if (!body) throw unreadable()
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  const cancel = () => {
    void reader.cancel().catch(() => undefined)
  }
  signal.addEventListener("abort", cancel, { once: true })
  try {
    while (true) {
      if (signal.aborted) throw interrupted()
      const { value, done } = await reader.read().catch((error: unknown) => {
        if (error instanceof TypeError) throw networkFailure()
        throw error
      })
      if (signal.aborted) throw interrupted()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        cancel()
        throw unreadable()
      }
      chunks.push(value)
    }
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size))) as unknown
  } finally {
    signal.removeEventListener("abort", cancel)
    reader.releaseLock()
  }
}

const failureSchema = z.object({
  error: z.object({
    status: z.string().optional(),
    message: z.string().optional(),
    details: z
      .array(
        z.object({
          reason: z.string().optional(),
          fieldViolations: z.array(z.object({ field: z.string().optional() })).optional(),
        }),
      )
      .optional(),
  }),
})
const geminiFailureCodes = new Set([
  "CANCELLED",
  "UNKNOWN",
  "INVALID_ARGUMENT",
  "DEADLINE_EXCEEDED",
  "NOT_FOUND",
  "ALREADY_EXISTS",
  "PERMISSION_DENIED",
  "RESOURCE_EXHAUSTED",
  "FAILED_PRECONDITION",
  "ABORTED",
  "OUT_OF_RANGE",
  "UNIMPLEMENTED",
  "INTERNAL",
  "UNAVAILABLE",
  "DATA_LOSS",
  "UNAUTHENTICATED",
  "API_KEY_INVALID",
  "API_KEY_EXPIRED",
  "API_KEY_SERVICE_BLOCKED",
  "SERVICE_DISABLED",
  "BILLING_DISABLED",
])
const knownFailureCode = (value: string | undefined): value is string => Boolean(value && geminiFailureCodes.has(value))
const geminiParameters = new Set([
  "model",
  "store",
  "contents",
  "systemInstruction",
  "generationConfig",
  "generationConfig.maxOutputTokens",
  "generationConfig.thinkingConfig",
  "generationConfig.thinkingConfig.thinkingLevel",
  "generationConfig.thinkingConfig.includeThoughts",
  "generationConfig.responseMimeType",
  "generationConfig.responseJsonSchema",
])
function geminiParameter(value: string | undefined) {
  return value && (
    geminiParameters.has(value) ||
    /^systemInstruction\.parts(?:\[0\](?:\.text)?)?$/.test(value) ||
    /^contents\[0\](?:\.role|\.parts(?:\[[0-6]\](?:\.text|\.inlineData(?:\.(?:mimeType|data))?)?)?)?$/.test(value)
  ) ? value : "unknown"
}

/** Match fixed provider phrases; no portion of its potentially sensitive message is returned. */
function messageDiagnostic(message: string | undefined) {
  const normalized = message?.toLowerCase() ?? ""
  const categories = [
    {
      code: "SCHEMA_TOO_COMPLEX",
      phrases: [
        "schema is too complex",
        "schema is too large",
        "schema has too many states",
        "constraint that has too many states",
        "exceeds the maximum allowed nesting depth",
      ],
    },
    {
      code: "API_KEY_INVALID",
      phrases: ["api key not valid", "api key is invalid", "api key not found", "api key expired"],
    },
    {
      code: "BILLING_REQUIRED",
      phrases: [
        "please enable billing",
        "billing is not enabled",
        "billing must be enabled",
        "billing account is disabled",
      ],
    },
    {
      code: "THINKING_CONFIG_INVALID",
      phrases: [
        "thinking level is not supported",
        "thinking_level is not supported",
        "thinking level minimal is not supported",
        "thinking budget is not supported",
        "thinking_budget is not supported",
      ],
    },
  ]
  return categories.find((category) => category.phrases.some((phrase) => normalized.includes(phrase)))?.code
}

const configurationWords = [
  "responseJsonSchema",
  "responseSchema",
  "additionalProperties",
  "anyOf",
  "oneOf",
  "type",
  "nesting",
  "depth",
  "scorecard",
  "score",
  "thinking",
  "model",
  "billing",
  "location",
  "schema",
  "states",
  "constraint",
  "enum",
  "property",
  "properties",
  "required",
  "token",
  "limit",
  "max",
  "min",
  "unsupported",
  "invalid",
  "array",
  "null",
  "integer",
  "format",
  "disabled",
].map((word) => ({ word, pattern: new RegExp("(?:^|[^a-z0-9])" + word + "(?:$|[^a-z0-9])", "i") }))

/** Only fixed public configuration words may leave an otherwise unclassified provider error. */
function configurationDiagnostic(message: string | undefined) {
  const normalized = (message ?? "")
    .replace(/response_json_schema/gi, "responseJsonSchema")
    .replace(/response_schema/gi, "responseSchema")
    .replace(/additional_properties/gi, "additionalProperties")
    .replace(/any_of/gi, "anyOf")
    .replace(/one_of/gi, "oneOf")
  let result = ""
  for (const { word, pattern } of configurationWords) {
    if (!pattern.test(normalized)) continue
    const candidate = result ? result + "." + word : word
    if (candidate.length <= 100) result = candidate
  }
  return result || "unknown"
}

export type GeminiModelCheck = {
  reachable: boolean
  providerStatus: number
  model: string
  supportsGeneration: boolean
  diagnostic?: string
}
const modelMetadataSchema = z.object({
  name: z.string().regex(/^models\/gemini-[a-z0-9][a-z0-9.-]{0,90}$/i),
  supportedGenerationMethods: z.array(z.string().max(100)).max(30),
})

/** Read-only model visibility; successful metadata does not establish that a generation request will succeed. */
export async function checkGeminiModel(model: string, apiKey: string, signal: AbortSignal): Promise<GeminiModelCheck> {
  const result: GeminiModelCheck = {
    reachable: false,
    providerStatus: 0,
    model: modelName.test(model) ? model : "unavailable",
    supportsGeneration: false,
  }
  if (!modelName.test(model) || !apiKey) return { ...result, diagnostic: "MODEL_CONFIGURATION_ERROR" }
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal.addEventListener("abort", abort, { once: true })
  if (signal.aborted) abort()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    abort()
  }, 5000)
  try {
    if (controller.signal.aborted) return { ...result, diagnostic: "ABORTED" }
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model, {
      method: "GET",
      headers: { "x-goog-api-key": apiKey },
      signal: controller.signal,
      cache: "no-store",
      redirect: "error",
    }).catch((error: unknown) => {
      if (error instanceof TypeError) throw networkFailure()
      throw error
    })
    result.providerStatus = response.status
    const value = await readProviderJson(response.body, response.ok ? 32_000 : 16_000, controller.signal)
    if (!response.ok) {
      const failure = failureSchema.safeParse(value)
      let diagnostic = "unknown"
      if (failure.success) {
        const reasons = failure.data.error.details?.map((detail) => detail.reason) ?? []
        diagnostic =
          reasons.find(knownFailureCode) ??
          messageDiagnostic(failure.data.error.message) ??
          (knownFailureCode(failure.data.error.status) ? failure.data.error.status : "unknown")
      }
      return { ...result, diagnostic }
    }
    const metadata = modelMetadataSchema.safeParse(value)
    if (!metadata.success) return { ...result, diagnostic: "INVALID_MODEL_METADATA" }
    return {
      ...result,
      reachable: true,
      supportsGeneration: metadata.data.supportedGenerationMethods.includes("generateContent"),
    }
  } catch (error) {
    const diagnostic = controller.signal.aborted
      ? timedOut
        ? "TIMEOUT"
        : "ABORTED"
      : error instanceof RafHttpError && error.diagnostic?.providerCode === "NETWORK_ERROR"
        ? "NETWORK_ERROR"
        : "UNREADABLE_MODEL_METADATA"
    return { ...result, diagnostic }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener("abort", abort)
  }
}

export function requestGemini(
  request: ReturnType<typeof buildGeminiRequest>,
  apiKey: string,
  sources: Source[],
  comparing: boolean,
  signal: AbortSignal,
) {
  return requestGeminiWith(request, apiKey, signal, (value) => parseGeminiResponse(value, sources, comparing))
}

/** POSTs one generateContent request and hands the reply to `read`. */
export async function requestGeminiWith<T>(
  request: ReturnType<typeof buildGeminiRequest>,
  apiKey: string,
  signal: AbortSignal,
  read: (value: unknown) => T,
): Promise<T> {
  if (!modelName.test(request.model) || !apiKey) throw new RafHttpError("The model configuration is unavailable.", 503)
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal.addEventListener("abort", abort, { once: true })
  if (signal.aborted) abort()
  const timer = setTimeout(abort, RAF_LIMITS.timeoutMs)
  try {
    if (controller.signal.aborted) throw interrupted()
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + request.model + ":generateContent",
      {
        method: "POST",
        headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(request.body),
        signal: controller.signal,
        cache: "no-store",
        redirect: "error",
      },
    ).catch((error: unknown) => {
      if (error instanceof TypeError) throw networkFailure()
      throw error
    })
    if (!response.ok) {
      let providerCode = "unknown"
      let providerParameter = "unknown"
      try {
        const parsed = failureSchema.safeParse(await readProviderJson(response.body, 16_000, controller.signal))
        if (parsed.success) {
          const reason = parsed.data.error.details
            ?.map((detail) => detail.reason)
            .find(knownFailureCode)
          providerCode =
            reason ?? messageDiagnostic(parsed.data.error.message) ??
            (knownFailureCode(parsed.data.error.status) ? parsed.data.error.status : "unknown")
          providerParameter = geminiParameter(
            parsed.data.error.details?.flatMap((detail) => detail.fieldViolations ?? [])[0]?.field,
          )
          if (providerCode === "INVALID_ARGUMENT" && providerParameter === "unknown") {
            providerParameter = configurationDiagnostic(parsed.data.error.message)
          }
        }
      } catch {
        // Provider messages and field descriptions can contain credentials or submitted text.
      }
      if (controller.signal.aborted) throw interrupted()
      if (response.status === 429)
        throw new RafHttpError("The model service is busy. Please try again shortly.", 429, 60, {
          providerStatus: 429,
          providerCode,
          providerParameter,
        })
      throw new RafHttpError("The model service is temporarily unavailable. Please try again later.", 503, undefined, {
        providerStatus: response.status,
        providerCode,
        providerParameter,
      })
    }
    const value = await readProviderJson(response.body, 256_000, controller.signal)
    return read(value)
  } catch (error) {
    if (controller.signal.aborted) throw interrupted()
    if (error instanceof RafHttpError) throw error
    throw new RafHttpError("The model service could not complete the review. Please try again later.", 502)
  } finally {
    clearTimeout(timer)
    signal.removeEventListener("abort", abort)
  }
}
