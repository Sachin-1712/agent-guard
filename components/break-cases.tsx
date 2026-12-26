"use client";

import { useState } from "react";

type Line = { sign: "−" | "+" | " "; text: string };

// Real changes from the census, with the servers' names left out.
const CASES: { title: string; tag: string; file: string; lines: Line[]; effect: string }[] = [
  {
    title: "Half the tools disappeared",
    tag: "Media server",
    file: "tools/list",
    lines: [
      { sign: " ", text: "get_scene" },
      { sign: "−", text: "create_scene" },
      { sign: "−", text: "start_photo_upload" },
      { sign: "−", text: "confirm_spend" },
      { sign: " ", text: "search_designs" },
    ],
    effect:
      "12 tools became 6 between two daily checks. Creating a scene had moved to the company's website, so an agent could no longer do it.",
  },
  {
    title: "Optional inputs were dropped",
    tag: "Checkout tool",
    file: "get_checkout_link",
    lines: [
      { sign: " ", text: "plan" },
      { sign: " ", text: "interval" },
      { sign: "−", text: "buyer_email" },
      { sign: "−", text: "store_handle" },
      { sign: "−", text: "accept_terms" },
    ],
    effect:
      "The tool rejects inputs it doesn't know. An agent still sending the buyer's email would be refused over something it never had to send.",
  },
  {
    title: "The schema looked fine",
    tag: "Settings tool",
    file: "settings.multiplayer",
    lines: [
      { sign: "−", text: "type: object or null" },
      { sign: "+", text: "(no type rules)" },
      { sign: "+", text: "description: “Naming it here is" },
      { sign: "+", text: "  refused and nothing is saved.”" },
    ],
    effect:
      "By its schema, the field now accepts anything. Only the description says that using it fails, so comparing schemas alone misses this one.",
  },
];

export function BreakCases() {
  const [selected, setSelected] = useState(0);
  const active = CASES[selected];

  return (
    <section className="on-navy rails relative bg-navy text-white">
      <div className="wrap py-16 sm:py-24">
        <h2 className="max-w-3xl text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
          Three real changes that would break an agent
        </h2>
        <div className="mt-10 grid gap-6 lg:grid-cols-[5fr_7fr] lg:gap-10">
          <div className="flex flex-col border-t border-navy-line">
            {CASES.map((item, i) => (
              <button
                key={item.title}
                type="button"
                aria-pressed={i === selected}
                aria-controls="break-case"
                onClick={() => setSelected(i)}
                className={`flex flex-1 cursor-pointer flex-col justify-center border-b border-navy-line px-5 py-4 text-left transition-colors ${
                  i === selected ? "bg-citron text-navy" : "text-white hover:bg-navy-raised"
                }`}
              >
                <span className={`text-sm ${i === selected ? "" : "text-navy-muted"}`}>{item.tag}</span>
                <span className="mt-0.5 text-lg font-semibold">{item.title}</span>
              </button>
            ))}
          </div>
          <div id="break-case" aria-live="polite" className="flex flex-col border border-navy-line bg-navy-raised lg:min-h-96">
            <p className="border-b border-navy-line px-5 py-3 font-mono text-sm text-navy-muted">{active.file}</p>
            <div className="overflow-x-auto py-4 font-mono text-sm leading-7">
              {active.lines.map((line) => (
                <p
                  key={line.text}
                  className={`px-5 whitespace-pre ${
                    line.sign === "−" ? "bg-coral/20 text-coral" : line.sign === "+" ? "bg-citron/10 text-citron" : "text-navy-muted"
                  }`}
                >
                  {line.sign} {line.text}
                </p>
              ))}
            </div>
            <p className="mt-auto border-t border-navy-line px-5 py-5 leading-relaxed">{active.effect}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
