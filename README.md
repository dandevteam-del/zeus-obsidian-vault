# Zeus Obsidian Vault

Standalone Obsidian-style vault UI for Zeus.

It scans Markdown, MDX, TXT, and JSON files from a Zeus workspace and turns them into:

- Vault tree
- Backlinks
- Operator graph
- Canvas planning view
- Bases for projects, clients, campaigns, skills, assets, decisions, and leads
- Static publish preview
- Command palette

## Quick Start

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open:

```text
http://localhost:3001/vault
```

By default `.env.example` points at `./sample-vault`. To index a real Zeus workspace, set:

```bash
ZEUS_VAULT_ROOT=/absolute/path/to/your/zeus/workspace
```

## Expected Zeus Folders

The indexer looks for these folders under `ZEUS_VAULT_ROOT`:

- `memory/`
- `zeus/memory/`
- `zeus/knowledge/`
- `zeus/docs/`
- `docs/`
- `skills/`
- `projects/`
- `clients/`
- `campaigns/`
- `zeus/control-center/docs/`
- `code-graph/modules/`

Missing folders are fine. The app shows which roots exist.

## Frontmatter

For stronger Bases, add Markdown metadata:

```markdown
---
type: project
status: active
owner: daniel
tags: [projects, clients]
---
```

Useful `type` values:

```text
project, client, campaign, decision, lead, asset, skill, memory, knowledge, docs
```

## Publish

The Publish tab writes a static preview to:

```text
public/vault-publish/index.html
```

That folder is ignored by git so private exports do not get committed accidentally.
