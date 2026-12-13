# Third-party figures: source checks

Rule for the report: a third-party number is used only if its primary source
can be opened and says what we claim it says.

## "~41% of APIs drift within 30 days": FOUND, usable only with its own wording

- Primary source: KushoAI, *State of Agentic API Testing 2026*
  <https://reports.kusho.ai/state-of-agentic-api-testing-2026> (read 2026-12-13)
- Exact sentence: "41% of APIs experience undocumented schema changes within
  30 days of initial test creation."
- What it actually measures: behavioural data from KushoAI's own customers,
  "2,616 organizations, 64,459 API test suites, 1.4 million test executions".
  So the population is the APIs those customers test on a vendor's testing
  platform, and the clock starts at test creation. It is not public APIs, and
  it is not MCP servers.
- The page has no definition of "undocumented schema change" and no
  detection method that I could find.
- The "within 30 days of any snapshot" framing found on blogs is a
  secondary paraphrase. Don't use it.

**If cited:** quote the sentence above, attribute it to the vendor report, and
say it covers APIs tested on that platform. Don't present it as a
measurement of MCP servers or of public APIs.

## "~17% of live remote MCP servers are unreachable": NOT FOUND, don't use

- No primary source found that states this.
- One search result attributed a "17%" to rapidclaw.dev
  (`/blog/mcp-servers-dead-what-it-means-2026`). That figure was described as
  the share meeting a "production bar", which is not unreachability, and the
  URL now redirects to an unrelated article, so it can't be checked.
- Per the hard rules, this figure stays out of the report.

## Prior work to read and cite in the post (not yet verified)

These surfaced while searching. They are one-shot or registry-wide checks.
None of their numbers have been read at the source yet, so none may be quoted
until they have been:

- dev.to, "I checked every MCP server in the official registry: about 1 in 10 is broken"
- digitalapplied.com, "MCP remote server health census, November 2026"
- arXiv 2605.22333 (authentication on live remote MCP servers)

This session's network couldn't reach these hosts. Reading them is a Phase 4 task.
