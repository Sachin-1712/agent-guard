# Post kit

Every number here comes from `analysis/results/`.

## Title options

1. I checked the same 200 MCP servers for 12 days. Dead listings were a bigger problem than breaking changes.
2. One in six MCP servers I measured never gave me a tool list
3. A quarter of MCP servers changed their tools in 12 days. Almost none of it broke anything.

## Portfolio card

I tracked 200 randomly sampled MCP servers for 12 days to see how often the tools behind AI agents fail or change. Of the 137 I could measure, 17.5% never returned a tool list, while only 3 of the 112 I could compare made a change that would break a plausible call.

## LinkedIn post

I spent 12 days checking the same 200 MCP servers, the services AI agents use to find and call tools.

I expected breaking changes to be the main problem. They weren't.

- 24 of the 137 servers I could measure (17.5%) never gave me a tool list. 13 of those just returned a 404.
- 29 of the 112 I could compare (26%) changed their tools or inputs.
- Only 3 of those 112 made a change that would refuse a plausible call.

One of the three looked harmless in the schema. The only warning was a sentence in the tool's description.

It's a small sample: 13 runs, from one location, on servers that don't need a login. The code and raw data are public, so you can check my work.

Full write-up: [link]
