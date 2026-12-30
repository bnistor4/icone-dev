# @italia-svg/mcp

[MCP](https://modelcontextprotocol.io) server (stdio) that gives AI agents the Italia SVG icons, brand logos and maps. It uses the three Italia SVG packages as runtime dependencies.

| Tool | Arguments | Returns |
| --- | --- | --- |
| `search_assets` | `query?`, `type?` (`icon`, `brand`, `region`, `macro-area`, `province`, `island`), `category?`, `limit?`, `offset?` | Matching assets and the total |
| `get_svg` | `name`, `type?` (`icon`, `brand`) | 24×24 SVG, React, Vue and Svelte components, licence and attribution |
| `get_png` | `name` | Official PNG brand asset URL, source, trademark notice and attribution |
| `get_region` | `region` (name, slug, `IT-52` or ISTAT `09`), optional `variant` | SVG path, view box, standalone SVG, codes, macro-area, capital, attribution |
| `get_macro_area` | `macroArea` (name, slug or ISTAT division code), optional `variant` | Standalone SVG, division code, member region codes, attribution |
| `get_province` | `province` (name, slug, ISTAT code, abbreviation, capital or alias), optional `variant` | Standalone SVG, metadata, capitals, attribution |
| `get_island` | `island` (name, slug or alias), optional `variant` | Standalone SVG, island or archipelago metadata, attribution |
| `get_italy` | Optional `variant` | Standalone national SVG and attribution |
| `list_categories` | `type?` | Categories with counts |

The server code is [MIT](./LICENSE). Brand logos are trademarks of their owners ([brands NOTICE](https://github.com/bnistor4/italia-svg/blob/main/packages/brands/NOTICE.md)); ISTAT region geometry and territorial data are CC BY 4.0 ([maps NOTICE](https://github.com/bnistor4/italia-svg/blob/main/packages/maps/NOTICE.md)). Both notices ship with the corresponding dependency.

## Setup

Requires Node.js 22.12 or newer. Run the server over stdio without a global install:

```sh
npx --yes @italia-svg/mcp
```

Alternatively, install it with `npm install -g @italia-svg/mcp` and run `italia-svg-mcp`.

**Claude Code**

```sh
claude mcp add italia-svg -- npx --yes @italia-svg/mcp
```

**Claude Desktop** (`claude_desktop_config.json`) and **Cursor** (`.cursor/mcp.json` or `~/.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "italia-svg": {
      "command": "npx",
      "args": ["--yes", "@italia-svg/mcp"]
    }
  }
}
```

**Devin**: add a custom MCP server with transport `STDIO`, command `npx` and arguments `--yes` and `@italia-svg/mcp`.

To run from a clone before the package is published, run `npm ci && npm run build:packages` at the repository root, then use `node` with the absolute path to `packages/mcp/dist/cli.js` instead.

## Without MCP

[`catalog.json`](https://github.com/bnistor4/italia-svg/blob/main/catalog.json) lists assets with their metadata and URLs. Each catalogued asset is also a [shadcn](https://ui.shadcn.com/docs/registry) item listed in [`registry/index.json`](https://github.com/bnistor4/italia-svg/blob/main/registry/index.json). Map tools default to `detailed` and accept `variant: "small"`; small map items in the registry end in `-small`:

```sh
npx shadcn@latest add https://raw.githubusercontent.com/bnistor4/italia-svg/main/registry/icon-moka.json
```

Both are generated and committed. After changing assets, run `npm run generate:catalog`.
