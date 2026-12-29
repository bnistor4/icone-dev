# @italia-svg/mcp

[MCP](https://modelcontextprotocol.io) server (stdio) that gives AI agents the Italia SVG icons, brand logos and region maps. No third-party dependencies.

| Tool | Arguments | Returns |
| --- | --- | --- |
| `search_assets` | `query?`, `type?` (`icon`, `brand`, `region`), `category?`, `limit?`, `offset?` | Matching assets and the total |
| `get_svg` | `name`, `type?` (`icon`, `brand`) | 24×24 SVG, React, Vue and Svelte components, licence and attribution |
| `get_region` | `region` (name, slug, `IT-52` or ISTAT `09`) | SVG path, view box, standalone SVG, codes, macro-area, capital, attribution |
| `list_categories` | `type?` | Categories with counts |

Brand logos are trademarks of their owners ([NOTICE](../brands/NOTICE.md)); region geometry is CC BY 4.0 ([NOTICE](../maps/NOTICE.md)).

## Setup

The package is not on npm yet, so build it from a clone (Node 22.12+):

```sh
git clone https://github.com/bnistor4/italia-svg.git
cd italia-svg && npm ci && npm run build:packages
```

Replace `/path/to/italia-svg` below with the clone's absolute path.

**Claude Code**

```sh
claude mcp add italia-svg -- node /path/to/italia-svg/packages/mcp/dist/cli.js
```

**Claude Desktop** (`claude_desktop_config.json`) and **Cursor** (`.cursor/mcp.json` or `~/.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "italia-svg": {
      "command": "node",
      "args": ["/path/to/italia-svg/packages/mcp/dist/cli.js"]
    }
  }
}
```

**Devin**: add a custom MCP server in the MCP settings with transport `STDIO`, command `node` and argument `/path/to/italia-svg/packages/mcp/dist/cli.js`. The path must exist, already built, on Devin's machine.

## Without MCP

[`catalog.json`](../../catalog.json) lists every asset with its metadata and URLs. Each one is also a [shadcn](https://ui.shadcn.com/docs/registry) item (`icon-*`, `brand-*`, `region-*`, listed in [`registry/index.json`](../../registry/index.json)):

```sh
npx shadcn@latest add https://raw.githubusercontent.com/bnistor4/italia-svg/main/registry/icon-moka.json
```

Both are generated and committed. After changing assets, run `npm run generate:catalog`.
