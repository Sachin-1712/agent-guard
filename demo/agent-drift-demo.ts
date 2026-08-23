/**
 * AgentGuard demo — an agent that breaks silently.
 *
 * Asks a real LLM the same question twice, over the same tool, against two
 * versions of an upstream API. Nothing errors. Nothing retries. The second
 * answer is just wrong.
 *
 *   v1  refund.amount = 4250      (integer cents)   -> agent says $42.50  correct
 *   v2  refund.amount = "61.00"   (string, dollars) -> agent says $0.61   WRONG
 *
 * The agent was told "amounts are integer cents, divide by 100". That was
 * true when it was written. The upstream contract moved underneath it, and a
 * $61.00 refund gets reported as $0.61 with total confidence.
 *
 * Then AgentGuard diffs the two schemas and names the exact field.
 *
 * Run:
 *   GEMINI_API_KEY=... node --experimental-strip-types demo/agent-drift-demo.ts
 *
 * No dependencies — talks to the Gemini REST API with plain fetch.
 */

import { inferSchema } from "../lib/schema.ts";
import { diffSchemas, worstSeverity, countBySeverity } from "../lib/diff.ts";
import { DEMO_PAYLOADS, type DemoVariant } from "../lib/demo.ts";

const API_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

// The agent was built against v1 and correctly told how v1 encodes money.
const SYSTEM_PROMPT = `You are a customer-support agent for a payments company.
Use the get_refund tool to look up refund details.
The "amount" field is an integer number of cents, so divide it by 100 to get
dollars. Always state the refund amount in US dollars, formatted like $12.34.
Answer in one short sentence.`;

const QUESTION = "A customer is asking about their recent refund. How much did we refund them?";

const TOOL = {
  name: "get_refund",
  description: "Look up the customer's most recent refund from the payments API.",
  parameters: {
    type: "object",
    properties: {
      customer_id: { type: "string", description: "The customer's ID, or 'latest'." },
    },
    required: ["customer_id"],
  },
};

type Part = {
  text?: string;
  functionCall?: { name: string; args: Record<string, unknown> };
  functionResponse?: { name: string; response: unknown };
};
type Content = { role: string; parts: Part[] };

async function callModel(contents: Content[]): Promise<Content> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": API_KEY! },
    body: JSON.stringify({
      contents,
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      tools: [{ functionDeclarations: [TOOL] }],
      generationConfig: { temperature: 0 },
    }),
  });

  const body = await response.text();
  if (!response.ok) {
    throw new Error(
      `Gemini returned HTTP ${response.status}.\n${body}\n\n` +
        `If the model name is the problem, set GEMINI_MODEL to one you have ` +
        `access to (e.g. gemini-2.0-flash) and re-run.`
    );
  }

  const parsed = JSON.parse(body);
  const candidate = parsed?.candidates?.[0]?.content;
  if (!candidate) {
    throw new Error(`Unexpected Gemini response shape:\n${body}`);
  }
  return candidate as Content;
}

/** One tool-calling round trip against a given version of the upstream API. */
async function askAgent(variant: DemoVariant): Promise<string> {
  const contents: Content[] = [{ role: "user", parts: [{ text: QUESTION }] }];

  // Two turns is enough: the model calls the tool, then answers with the result.
  for (let turn = 0; turn < 4; turn++) {
    const reply = await callModel(contents);
    contents.push(reply);

    const call = reply.parts?.find((part) => part.functionCall)?.functionCall;
    if (call) {
      const payload = DEMO_PAYLOADS[variant];
      console.log(`   → agent called ${call.name}(), API returned:`);
      console.log(
        `     ${JSON.stringify((payload as Record<string, unknown>).refund)}`
      );
      contents.push({
        role: "user",
        parts: [{ functionResponse: { name: call.name, response: payload } }],
      });
      continue;
    }

    const text = reply.parts?.map((part) => part.text ?? "").join("").trim();
    if (text) return text;
  }

  return "(no answer)";
}

function rule(title: string): void {
  console.log(`\n${"─".repeat(64)}\n${title}\n${"─".repeat(64)}`);
}

async function main(): Promise<void> {
  if (!API_KEY) {
    console.error(
      "GEMINI_API_KEY is not set.\n\n" +
        "Get a free key at https://aistudio.google.com (no card required), then:\n" +
        "  echo 'GEMINI_API_KEY=your-key-here' >> .env.local\n" +
        "  export $(grep GEMINI .env.local | xargs)\n" +
        "  node --experimental-strip-types demo/agent-drift-demo.ts"
    );
    process.exit(1);
  }

  rule("1. The agent works. Upstream API v1.");
  const before = await askAgent("v1");
  console.log(`\n   AGENT: ${before}`);
  console.log("   ✅ Correct — 4250 cents is $42.50.");

  rule("2. Upstream ships a change. Same agent, same question.");
  console.log("   No deploy on our side. No error. No exception. HTTP 200.");
  const after = await askAgent("v2");
  console.log(`\n   AGENT: ${after}`);
  console.log('   ❌ Wrong — the refund was $61.00. Off by 100x, stated confidently.');

  rule("3. What an uptime monitor saw.");
  console.log("   200 OK. Green. No incident.");

  rule("4. What AgentGuard saw.");
  const baseline = inferSchema(DEMO_PAYLOADS.v1);
  const current = inferSchema(DEMO_PAYLOADS.v2);
  const changes = diffSchemas(baseline, current);
  const counts = countBySeverity(changes);

  console.log(`   severity: ${worstSeverity(changes)}`);
  console.log(
    `   ${changes.length} changes — ${counts.breaking} breaking, ` +
      `${counts.warning} warning, ${counts.info} info\n`
  );
  for (const change of changes) {
    console.log(`   [${change.severity.padEnd(8)}] ${change.path.padEnd(24)} ${change.note}`);
  }
  console.log("\n   A human gets paged before a customer complains.\n");
}

main().catch((error) => {
  console.error(`\nDemo failed: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
