import type { Metadata } from "next";
import { CompatibilityWorkspace } from "@/components/compatibility/workspace";
import { runCompatibility } from "@/lib/compatibility/runner";
import { liveConfiguration } from "@/lib/compatibility/nebius";

export const metadata: Metadata = {
  title: "Compatibility Lab — AgentGuard",
  description:
    "Compare tool contracts, replay agent tasks, and inspect deterministic assertions and observable traces.",
};
export const dynamic = "force-dynamic";

export default async function CompatibilityPage() {
  return (
    <CompatibilityWorkspace
      initialReport={await runCompatibility("type-change")}
      live={liveConfiguration()}
    />
  );
}
