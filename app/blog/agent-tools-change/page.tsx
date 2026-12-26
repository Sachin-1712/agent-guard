import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { LINKS } from "@/lib/links";

const TITLE = "My AI agent got a refund wrong by 100x. Nothing crashed.";
const DESCRIPTION =
  "I built a tool to catch API changes that quietly break AI agents, then tracked 200 MCP servers to see how often it happens.";

export const metadata: Metadata = {
  title: `${TITLE} — AgentGuard`,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, type: "article", publishedTime: "2026-12-26" },
};

// From research/mcp-census/analysis/results/results.json.
const RESULTS = [
  { label: "Never gave me a tool list", count: 24, of: 137 },
  { label: "Changed their tools or inputs", count: 29, of: 112 },
  { label: "Broke a plausible call", count: 3, of: 112 },
] as const;

function Results() {
  return (
    <figure className="my-10 border border-line bg-panel p-6 sm:p-8">
      <figcaption className="text-lg font-semibold">What 200 MCP servers did over 12 days</figcaption>
      <dl className="mt-6 space-y-5">
        {RESULTS.map(({ label, count, of }) => (
          <div key={label}>
            <div className="flex flex-wrap justify-between gap-x-4">
              <dt>{label}</dt>
              <dd className="font-semibold">
                {count} of {of} ({((count / of) * 100).toFixed(1)}%)
              </dd>
            </div>
            <div aria-hidden="true" className="mt-2 h-3 bg-line">
              <div className="h-full bg-ink" style={{ width: `${(count / of) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-6 text-sm leading-relaxed text-muted">
        Random sample from the official MCP Registry. 13 runs, 15 to 26 December
        2026. I left out 59 servers that needed a login. 137 could be measured,
        and 112 worked often enough to compare with themselves.
      </p>
    </figure>
  );
}

export default function BlogPost() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <article>
          <header className="on-navy rails relative bg-navy text-white">
            <div className="wrap py-14 sm:py-20">
              <h1 className="max-w-4xl text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
                {TITLE}
              </h1>
              <p className="mt-6 max-w-2xl text-lg leading-relaxed text-navy-muted">{DESCRIPTION}</p>
              <p className="mt-6 text-sm text-navy-muted">
                Sachin, <time dateTime="2026-12-26">26 December 2026</time>
              </p>
            </div>
          </header>

          <div className="prose-post mx-auto w-full max-w-2xl px-5 py-12 sm:py-16">
            <p>
              I gave an AI agent one job: look up a refund and tell the customer
              the amount. The payments API returned <code>4250</code>, in cents.
              The agent said $42.50, which was right.
            </p>
            <p>
              Then I changed the API, as another company might change theirs
              without telling you. It now returned <code>&quot;61.00&quot;</code>,
              no longer in cents. I asked the same agent the same question.
            </p>
            <blockquote>We recently refunded the customer $0.61.</blockquote>
            <p>
              There was no error, and the API answered 200 OK. An uptime monitor
              would have stayed green while the agent gave a customer the wrong
              number.
            </p>

            <h2>So I built something to catch it</h2>
            <p>
              AgentGuard is a prototype that saves the shape of an API&apos;s
              response: the name and type of every field, but none of the
              values. When you check again, it compares the two shapes. For that
              refund, it reports that <code>refund.amount</code> went from a
              number to a string, and marks it as breaking.
            </p>
            <p>
              It also works with MCP servers, which are how many agents find and
              call tools. I thought that was where the real problem would be. An
              MCP server belongs to someone else, and its tools can change at any
              time.
            </p>
            <p>
              But I had made my example up. I didn&apos;t know how often this
              happens in real life, so I decided to measure it before building
              any more.
            </p>

            <h2>First, my own script was wrong</h2>
            <p>
              I took a random 200 servers from the official MCP Registry. About
              once a day, a script connected to each one, asked for its list of
              tools and disconnected. It never called a tool.
            </p>
            <p>
              The trial runs were humbling. Three servers &quot;timed out&quot; in
              under a second, although two of them had worked in the trial before.
              They were almost certainly fine. When a site has several addresses,
              Node gives each connection attempt 250 milliseconds by default, and
              then gives up. A healthy server that is far away can look dead.
            </p>
            <p>
              An earlier trial had labelled four servers as needing a login when
              they were really blocking bots. That mistake would have removed them
              from the study for good.
            </p>
            <p>
              I fixed both, threw the trial data out of the results, and started
              again. If I had trusted the first numbers, I would have published
              my own bugs as findings.
            </p>

            <h2>Then the answer wasn&apos;t the one I expected</h2>
            <Results />
            <p>
              Tools do change. About a quarter of the servers I could compare
              changed a tool or its inputs in 12 days. Most of that was harmless,
              such as a new tool or a new optional input.
            </p>
            <p>
              Only three servers made a change that would refuse a call an agent
              might plausibly make. That is too few to call a precise rate, but it
              is much rarer than I had assumed when I started building.
            </p>
            <p>
              The bigger problem was servers that never worked at all: 24 of the
              137 I could measure. 13 of those answered every check with a 404.
              They were still listed as active when I drew the sample.
            </p>

            <h2>The change my script missed</h2>
            <p>
              One of the three breaking changes got past my script. A settings
              tool had removed all the rules about what one field could contain.
              By the schema alone, that looks safer, because the field now accepts
              anything.
            </p>
            <p>
              The field&apos;s new description said the opposite: naming it
              &quot;is refused and nothing is saved&quot;. The only warning was a
              sentence written in plain English. It turned up when the unclear
              changes were read one by one, which I did with help from Claude.
            </p>
            <p>
              AgentGuard compares structure, so it would have missed this too.
              That is a real gap in the idea, and I wouldn&apos;t have found it
              without looking at real servers.
            </p>

            <h2>What I&apos;d do if you&apos;re building an agent</h2>
            <ul>
              <li>
                <strong>Check that a server gives you its tools</strong> before you
                rely on it. Being listed in a registry doesn&apos;t mean it works.
              </li>
              <li>
                <strong>Fetch tool definitions fresh,</strong> but keep the old copy
                so you can see what changed.
              </li>
              <li>
                <strong>Compare descriptions as well as schemas.</strong> Sometimes
                the breaking change is only in the words.
              </li>
              <li>
                <strong>Check units and formats in your own code.</strong>{" "}
                Don&apos;t leave the model to notice that cents became a decimal.
              </li>
            </ul>

            <h2>Was it worth building?</h2>
            <p>
              Not as a business, I think. Other tools already watch for these
              changes, and my own data says that breaking ones are uncommon. I&apos;ve
              taken down the pricing and waitlist, and I&apos;m keeping AgentGuard
              as an open project.
            </p>
            <p>
              Measuring first would have been cheaper than building first. That is
              the part I&apos;ll take into the next project.
            </p>
            <p>
              The study is small, ran from one location, and covers only servers
              that don&apos;t need a login. The{" "}
              <a href={LINKS.report}>full report</a> has the method, the limits and
              every number, and the <a href={LINKS.repo}>code and raw data</a> are
              public. You can also <Link href="/health-check">check an API yourself</Link>.
            </p>
          </div>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
