# I checked the same 200 MCP servers for 12 days. Dead listings were a bigger problem than breaking changes.

I expected to write about tools changing under agents. They do change: 29 of the 112 servers I could compare (26%) altered their tool list or a tool's inputs in 12 days. But only 3 of those 112 made a change that would refuse a call an agent might plausibly make.

The bigger problem was duller. Of the 137 servers I could measure, 24 (17.5%) never once gave my client a list of tools. They sit in the official registry, marked active, and 13 of them answered every request with a 404.

*Sample: 200 servers from the official MCP Registry. 13 runs, 15 to 26 December 2026 (UTC).*

## Why this matters

An agent that uses the [Model Context Protocol](https://modelcontextprotocol.io) (MCP) asks a server which tools it has, then calls them. The server belongs to someone else, and they can change it whenever they like.

The [tools page of the MCP spec](https://modelcontextprotocol.io/specification/latest/server/tools) defines a notification for "the tool list changed", but I found no per-tool version number or deprecation flag there. If you have saved a tool definition, written a prompt around it, or hard-coded a workflow, nothing in the tool itself tells you that it is about to stop working.

I wanted to know how often that happens, on servers I didn't choose by hand.

## How I measured it

I took the public listing of the official registry on 13 December 2026. I kept active entries with a fixed HTTPS address and no declared login header, allowed at most three per host, and drew a random 200 with a fixed seed.

About once a day, a script opened one session with each server using the official TypeScript SDK. It sent the handshake, asked for the tool list, and closed the session. It never called a tool, never tried to log in and never retried. Every request named the project and linked to its repository.

59 of the 200 asked for a login on the first run. I counted them and left them alone, because needing a login isn't a fault. That left 141 servers to follow.

For each tool I stored fingerprints of its name, inputs, outputs and description, and compared each run with the server's previous working run. A script flagged changes that looked breaking. Every flagged change, and every change the script couldn't classify, was then read one by one against the full before and after schemas. I used Claude, an AI assistant, for that reading and for much of the code, and the verdict on each change is published so you can disagree with it.

Three limits matter most when reading the numbers:

- **It's a small sample.** The ranges in brackets below are 95% confidence intervals, and some are wide.
- **I planned 14 runs and stopped at 13.** GitHub's scheduler also skipped or delayed some days, so the runs aren't evenly spaced.
- **Everything ran from GitHub's servers.** A site that blocks cloud traffic looks different from there than it would from your laptop.

## What I found

### One in six never worked

![Bar chart: 105 servers gave their tool list on every measurable run, 8 on some runs and 24 never](analysis/results/1-availability.svg)

Of the 137 servers with at least one measurable run:

- **105 (76.6%)** gave their tool list every time.
- **8 (5.8%)** gave it on some runs.
- **24 (17.5%, range 12.1–24.7%)** never did.

The other four of the 141 blocked my script as a bot on every run. I left them out instead of calling them broken.

Very few of the 24 were offline in the usual sense. Only 5 of the 141 (3.5%) gave no response at all on every run. The rest answered, but not with anything an agent could use: 13 returned a 404, one said its domain had been retired, one asked for payment, and one spoke a newer version of the protocol than my SDK supported. A basic uptime check that only asks "did something answer?" would pass most of them.

Failures were also sticky. The 24 failed on all 13 runs, while most of the rest worked on all of theirs. On this evidence, a retry won't rescue a dead listing.

Others have measured this in one-off checks, and their figures vary with the method. [Digital Applied](https://www.digitalapplied.com/blog/mcp-remote-server-health-census-november-2026) found 112 failures in 1,000 registry endpoints in November. [The Ops Log](https://dev.to/theopslog/i-checked-every-mcp-server-in-the-official-registry-about-1-in-10-is-broken-1ehj) put it at 23–25% of 10,716 endpoints. Measured against all 200 servers I sampled, including those needing a login, mine is 12%.

### Handshakes were usually quick

![Histogram of median handshake time per server: median 279 ms, 95th percentile 1,011 ms](analysis/results/2-latency.svg)

Across the 113 servers that worked at least once, the typical handshake took 279 ms. The slowest 5% took more than about a second (95th percentile: 1,011 ms). That is from one location, so treat it as a rough guide.

### A quarter changed their tools

![Bar chart of change types by number of servers: descriptions 20, input schemas 20, tools added 12, output schemas 7, tools removed 1, renamed 0, broke a plausible old call 3](analysis/results/3-change-kinds.svg)

112 servers worked on two or more runs, so I could compare them with themselves. Of those, 29 (25.9%, range 18.7–34.7%) added or removed a tool, or changed a tool's inputs.

Most of that was growth. 12 servers added tools and only one removed any. Input schemas changed on 20 servers and descriptions on 20. I count servers, not changes, because one very active server made 160 of the 373 changes by itself.

![Line chart: servers with changed tools rose from 6 by the second run to 29 by the thirteenth](analysis/results/4-servers-changed.svg)

The count rose on almost every run, so a longer study would probably find more than a quarter.

### Very few changes broke anything

After that reading, I count **3 of 112 servers (2.7%, range 0.9–7.6%)** with a change that would refuse a plausible call. Two more made changes that only refuse odd calls, such as one with no arguments at all. Counting those makes it 5 of 112 (4.5%).

With three cases, the honest conclusion is "uncommon over 12 days", not a precise rate. I also judged only whether a call would be accepted. I didn't assess changes to outputs, which happened on 7 servers, or whether a reworded description would lead a model to choose a different tool.

## What breaks agents in practice

The three cases broke in three different ways. I've left the names out, because changing your own server isn't wrongdoing.

**The feature moved.** One media server went from 12 tools to 6 overnight. The tools for creating a scene, uploading a photo and approving a spend all disappeared. A remaining tool's description explained that this work now happens on the company's website. An agent halfway through that workflow would have had nowhere to go.

**Optional arguments vanished.** A shop's checkout tool dropped three optional inputs, including the buyer's email. The schema also forbids unknown inputs. An agent still sending the email, which was valid one run earlier, would now be refused over an argument it never had to send.

**The schema got looser, but the call stopped working.** This one surprised me most. A settings tool removed all the type rules from one field, so by the schema alone it now accepts anything. My script didn't flag it. But the field's new description says that naming it "is refused and nothing is saved". The only warning was a sentence in plain English.

That third case changed how I think about the problem. A schema diff would have caught two of the three. The other needed something to read the description.

There's a fourth kind of break that no schema comparison will catch: access. One finance server worked on 11 runs, then began asking for an account on the last two. Its tools may be identical. An agent without a login can't use any of them.

If I were putting an agent on third-party MCP servers tomorrow, I would:

1. **Ask for the tool list before relying on a server.** A registry entry, or a response of any kind, isn't proof that it works.
2. **Fetch tool definitions fresh** instead of saving them for long periods.
3. **Save a copy anyway and compare it,** including the descriptions, so a person can see what changed.
4. **Treat "now needs a login" as a breaking change,** and make the agent say so instead of working around it.

## What I'd build next

This began as research for AgentGuard, a prototype I wrote that records the shape of an API or MCP server and reports differences. The data made me less convinced that it should be a product. Several tools already do this, and breaking changes were rarer than I had assumed.

It did tell me what I'd do differently. I'd check that a server can do its job before checking for changes, and I'd compare descriptions as carefully as schemas.

## Limitations, and how to reproduce this

Beyond the three limits above:

- The sample covers one registry, and only servers that work without a login.
- One check a day misses short outages, and changes that were undone the same day.
- On 21 December, three servers that otherwise worked failed together. Two share a hosting network, so the cause may have been the route from GitHub. This is why I use "never worked" as the headline and not "failed at least once", which was 9 of 141 for no response at all.
- "Would break a call" is a judgement from the schema and description. I never called the tools to confirm it.

The code, raw data, server list and the verdict on each change are in [the repository](https://github.com/Sachin-1712/agent-guard/tree/claude/landing-page-waitlist-xl8jnr/research/mcp-census). With Node 22.18 or later, this rebuilds every number and chart from the stored data without contacting any server:

```bash
cd research/mcp-census
npm ci
npm run analyze
```

If you find a mistake, please open an issue.
