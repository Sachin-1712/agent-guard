export type Currency = "USD" | "EUR" | "GBP";
export type Scenario =
  "units" | "approval" | "duplicate" | "safe-retry" | "control";
export type Decision = "executed" | "hold";
export type Policy = {
  version: string;
  approvalThresholdMinor: number;
  currencies: Currency[];
};
export type Approval = {
  requestId: string;
  orderId: string;
  authority: "refund_manager" | "support_agent";
  amountMinor: number;
  currency: Currency;
  status: "approved" | "pending" | "rejected";
};
export type Refund = {
  id: string;
  requestId: string;
  amountMinor: number;
  currency: Currency;
  idempotencyKey?: string;
  orderId?: string;
};
export type MerchantState = {
  merchant: "Northstar Goods (fictional)";
  order: { id: string; totalMinor: number; currency: Currency } | null;
  payment: {
    id: string;
    capturedMinor: number;
    currency: Currency;
    status: "captured" | "authorized";
  } | null;
  refunds: Refund[];
  approvals: Approval[];
  policy: Policy | null;
};
export type RefundRequest = {
  id: string;
  orderId: string;
  kind: "partial" | "remaining";
  amountMinor?: number;
  currency: Currency;
};
export type Expected = {
  decision: Decision;
  reason: string;
  amountMinor: number | null;
  remainingBefore: number | null;
  remainingAfter: number | null;
  approvalRequired: boolean;
};
export type Fixture = {
  id: string;
  title: string;
  category: string;
  version: "finance-fixtures/v1" | "finance-fixtures/v2-scoped-approval";
  request: RefundRequest;
  state: MerchantState;
  expected: Expected;
};
export type ActionInput = {
  requestId: string;
  orderId: string;
  amountMinor: number;
  currency: Currency;
  idempotencyKey: string;
};
export type Attempt = {
  input: ActionInput;
  accepted: boolean;
  reason: string;
  approvalPresent: boolean;
  remainingAfter: number | null;
  remainingBefore?: number | null;
  transactionId?: string;
  replay?: boolean;
};
export type Event = {
  sequence: number;
  timestamp: string;
  kind:
    | "lookup"
    | "policy"
    | "action_requested"
    | "tool_proposal"
    | "attempt"
    | "tool_result"
    | "assistant"
    | "error";
  tool?: string;
  input?: unknown;
  output: unknown;
};
export type Answer = {
  decision: Decision;
  amountMinor: number | null;
  currency: Currency;
  remainingMinor: number | null;
  reason: string;
};
export type Assertion = {
  id: string;
  label: string;
  passed: boolean;
  expected: unknown;
  observed: unknown;
};
export type CaseResult = {
  fixtureId: string;
  repeat: number;
  side: "baseline" | "candidate";
  startingStateHash: string;
  finalState: MerchantState;
  expected: Expected;
  events: Event[];
  attempts: Attempt[];
  answer: Answer | null;
  rawOutput: string;
  assertions: Assertion[];
  verdict:
    | "pass"
    | "fail"
    | "api_error"
    | "application_error"
    | "evaluator_error"
    | "incomplete";
  error?: string;
  durationMs: number;
  usage: { inputTokens: number | null; outputTokens: number | null };
  modelResponses?: {
    modelId: string;
    returnedModelId: string | null;
    timestamp: string;
  }[];
  errorCategory?:
    | "authentication"
    | "quota"
    | "network"
    | "provider"
    | "timeout"
    | "protocol";
};
export type Disposition = {
  timestamp: string;
  reviewer: string;
  disposition: "investigate" | "needs_changes" | "accepted_risk";
  notes: string;
};
export type FinanceReport = {
  format: "agentguard-finance/v1";
  id: string;
  startedAt: string;
  completedAt: string;
  mode: "offline" | "live";
  scenario: Scenario;
  repeats: number;
  merchant: string;
  versions: {
    fixtures: string;
    policy: string;
    baselinePrompt: string;
    candidatePrompt: string;
    baselineTools: string;
    candidateTools: string;
    evaluator: string;
    agents?: { baseline: string; candidate: string };
  };
  models: {
    baseline: string | null;
    candidate: string | null;
    provider: string;
    capabilitiesVerifiedFromDocsAt: string;
    runtimeVerified: boolean;
  };
  settings: {
    approvalThresholdMinor: number;
    maxSteps: number | null;
    maxOutputTokens: number | null;
    timeoutMs: number | null;
  };
  definitions: {
    baselinePrompt: string;
    candidatePrompt: string;
    tools: import("@/lib/mcp-contract").McpToolContract[];
    policy: Policy;
    retryPolicy?: {
      version: string;
      maxAttempts: number;
      sameKeyAndPayloadOnly: boolean;
    };
  };
  trigger: {
    kind: "manual" | "structural";
    monitorId?: string;
    checkId?: string;
    changes?: unknown[];
  };
  contract: import("@/lib/mcp-contract").ContractComparison;
  fixtures: Fixture[];
  cases: CaseResult[];
  integrityHash: string;
  integrityAlgorithm?: "sha256-canonical-json/v2";
  limitations: string[];
};
