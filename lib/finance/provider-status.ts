import type { CaseResult } from "./types";

export class NebiusDiagnosticError extends Error {
  constructor(
    readonly diagnostic: {
      category: NonNullable<CaseResult["errorCategory"]>;
      incomplete: boolean;
      message: string;
    },
  ) {
    super(diagnostic.message);
  }
}

export function providerFailure(error: unknown): {
  category: NonNullable<CaseResult["errorCategory"]>;
  incomplete: boolean;
  message: string;
} {
  if (error instanceof NebiusDiagnosticError) return error.diagnostic;
  const value =
    error && typeof error === "object"
      ? (error as {
          name?: string;
          statusCode?: number;
          cause?: unknown;
          code?: string;
        })
      : {};
  const name = value.name ?? "";
  if (/Abort|Timeout/.test(name))
    return {
      category: "timeout",
      incomplete: true,
      message: "Provider timed out; run is incomplete.",
    };
  if (
    /ToolChoiceViolation|NoOutputGenerated|InvalidToolInput|NoSuchTool|InvalidResponseData/.test(
      name,
    )
  )
    return {
      category: "protocol",
      incomplete: true,
      message:
        "Model did not complete the tool/result protocol; run is incomplete.",
    };
  if (value.statusCode === 401 || value.statusCode === 403)
    return {
      category: "authentication",
      incomplete: false,
      message:
        "Nebius authentication/authorization failed. Check the local key and project permissions.",
    };
  if (value.statusCode === 402 || value.statusCode === 429)
    return {
      category: "quota",
      incomplete: false,
      message:
        "Nebius credit/quota or rate limit prevented completion. No automatic retry was made.",
    };
  if (
    name === "TypeError" ||
    /Fetch|Connect/.test(name) ||
    /ECONN|ENOTFOUND|EAI_AGAIN/.test(value.code ?? "")
  )
    return {
      category: "network",
      incomplete: false,
      message:
        "Network connection to Nebius failed. No upstream request details are exported.",
    };
  if (value.cause && value.cause !== error) {
    const cause = value.cause as { code?: string; name?: string };
    if (/ECONN|ENOTFOUND|EAI_AGAIN/.test(cause.code ?? ""))
      return {
        category: "network",
        incomplete: false,
        message: "Network connection to Nebius failed.",
      };
  }
  return {
    category: "provider",
    incomplete: false,
    message:
      "Nebius provider run failed. Check model availability and local configuration.",
  };
}

/** Whitelist metadata, never SDK response/request headers or private reasoning. */
export function responseProvenance(response: {
  modelId: string;
  timestamp: Date;
  body?: unknown;
}) {
  const body =
    response.body && typeof response.body === "object"
      ? (response.body as { model?: unknown })
      : null;
  const returnedModelId = typeof body?.model === "string" ? body.model : null;
  return {
    modelId: returnedModelId ?? response.modelId,
    returnedModelId,
    timestamp: response.timestamp.toISOString(),
  };
}
