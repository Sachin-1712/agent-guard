import type { Results, Share } from "./metrics.ts";
import { share } from "./metrics.ts";

// Every change the diff rules flagged as breaking, and every one they could not
// classify, was read one by one against the stored schemas (by Claude, on
// 2026-12-26). The verdicts live here so the counts can be recomputed and a
// reader can disagree with them.
//
//   breaks     a call a real agent would plausibly make is now refused
//   edge_case  only an odd call is refused (an empty one, or 1.5 products)
//   harmless   every call the old schema allowed is still allowed

export type Verdict = "breaks" | "edge_case" | "harmless";
type Entry = { server_id: string; day: string; tools: string[]; verdict: Verdict; why: string };

export const REVIEW: Entry[] = [
  {
    server_id: "com.nightmarquee/studio",
    day: "2026-12-19",
    tools: ["add_photo_from_url", "confirm_spend", "create_scene", "pick_take", "quote", "start_photo_upload"],
    verdict: "breaks",
    why: "12 tools became 6. The description says scenes are now made on the website instead.",
  },
  {
    server_id: "io.fixmyplant/fixmyplant",
    day: "2026-12-16",
    tools: ["get_checkout_link"],
    verdict: "breaks",
    why: "Three optional arguments removed while additionalProperties is false, so a call that sends one is refused.",
  },
  {
    server_id: "org.r3js/r3",
    day: "2026-12-21",
    tools: ["r3_publish_settings_set"],
    verdict: "breaks",
    why: "settings.multiplayer lost all its type rules, which looks looser, but its new description says naming it is refused.",
  },
  {
    server_id: "io.github.kingsleyonoh/spanne",
    day: "2026-12-24",
    tools: ["spanne_plan"],
    verdict: "edge_case",
    why: "products went from number to integer from 1 to 1,000,000. Only a fractional or out-of-range product count is refused.",
  },
  {
    server_id: "pl.oleba/remonty",
    day: "2026-12-19",
    tools: ["ask_oleba"],
    verdict: "edge_case",
    why: "minProperties 1 added. Only a call with no arguments at all is refused.",
  },
  {
    server_id: "com.chaink9/chaink9",
    day: "2026-12-16",
    tools: ["verdict"],
    verdict: "harmless",
    why: "The token pattern accepts a second address format as well as the old one.",
  },
  {
    server_id: "com.musicbun/ai-song-lyrics-generator",
    day: "2026-12-16",
    tools: ["create_song"],
    verdict: "harmless",
    why: "Length limits and an enum dropped, and one argument became optional.",
  },
  {
    server_id: "io.github.kingsleyonoh/spanne",
    day: "2026-12-17",
    tools: [
      "idealo_catalogue_run_results",
      "idealo_catalogue_run_start",
      "idealo_offers",
      "spanne_monitor_create",
      "spanne_monitor_update",
      "spanne_store_catalogue",
    ],
    verdict: "harmless",
    why: "Number limits of 2^53 - 1 dropped, and one more status value allowed.",
  },
  {
    server_id: "io.github.kingsleyonoh/spanne",
    day: "2026-12-19",
    tools: ["spanne_monitor_create", "spanne_monitor_update"],
    verdict: "harmless",
    why: "New optional alert settings and shorter descriptions.",
  },
  {
    server_id: "io.github.kingsleyonoh/spanne",
    day: "2026-12-24",
    tools: ["spanne_monitor_create", "spanne_monitor_update"],
    verdict: "harmless",
    why: "List length limits dropped and new optional arguments.",
  },
];

export type Reviewed = { breaks: Share; breaks_or_edge_case: Share; unread: string[]; entries: Entry[] };

export function applyReview(r: Results, review: Entry[] = REVIEW): Reviewed {
  const read = new Set(review.flatMap((e) => e.tools.map((t) => `${e.server_id} ${e.day} ${t}`)));
  const unread = [...r.breaking_events, ...r.review_events]
    .map((e) => `${e.server_id} ${e.seen_at.slice(0, 10)} ${e.change.kind === "renamed" ? e.change.from : e.change.tool}`)
    .filter((key) => !read.has(key));
  const servers = (...v: Verdict[]) => new Set(review.filter((e) => v.includes(e.verdict)).map((e) => e.server_id)).size;
  const of = r.changes.comparable_servers;
  return {
    breaks: share(servers("breaks"), of),
    breaks_or_edge_case: share(servers("breaks", "edge_case"), of),
    unread: [...new Set(unread)],
    entries: review,
  };
}
