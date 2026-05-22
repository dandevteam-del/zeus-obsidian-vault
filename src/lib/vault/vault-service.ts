import { promises as fs } from 'fs'
import path from 'path'
import crypto from 'crypto'

export type VaultKind =
  | 'memory'
  | 'knowledge'
  | 'docs'
  | 'skill'
  | 'project'
  | 'decision'
  | 'client'
  | 'campaign'
  | 'lead'
  | 'asset'
  | 'code'
  | 'note'

export type VaultItem = {
  id: string
  title: string
  name: string
  relativePath: string
  root: string
  kind: VaultKind
  extension: string
  size: number
  updatedAt: string
  frontmatter: Record<string, string>
  tags: string[]
  links: string[]
  excerpt: string
  wordCount: number
  missingMetadata: string[]
}

export type VaultGraphNode = {
  id: string
  label: string
  kind: VaultKind
  group: string
  size: number
}

export type VaultGraphLink = {
  source: string
  target: string
  type: 'links_to' | 'references' | 'same_base'
}

export type VaultBase = {
  id: string
  label: string
  description: string
  items: VaultItem[]
}

export type VaultResponse = {
  generatedAt: string
  roots: Array<{ key: string; label: string; absolutePath: string; exists: boolean }>
  items: VaultItem[]
  backlinks: Record<string, VaultItem[]>
  graph: {
    nodes: VaultGraphNode[]
    links: VaultGraphLink[]
  }
  bases: VaultBase[]
  commands: Array<{ id: string; label: string; description: string; href?: string }>
  agentOs: {
    strengths: string[]
    gaps: string[]
    nextActions: string[]
    orphanedNotes: VaultItem[]
    metadataDebt: VaultItem[]
    staleItems: VaultItem[]
  }
}

const WORKSPACE_ROOT = path.resolve(process.env.ZEUS_VAULT_ROOT || process.cwd())
const MAX_FILES = 900
const MAX_BYTES = 220_000
const VAULT_ROOTS = [
  { key: 'memory', label: 'Session Memory', relativePath: 'memory' },
  { key: 'zeus-memory', label: 'Zeus Memory', relativePath: 'zeus/memory' },
  { key: 'zeus-knowledge', label: 'Zeus Knowledge', relativePath: 'zeus/knowledge' },
  { key: 'zeus-docs', label: 'Zeus Docs', relativePath: 'zeus/docs' },
  { key: 'workspace-docs', label: 'Workspace Docs', relativePath: 'docs' },
  { key: 'skills', label: 'Skills', relativePath: 'skills' },
  { key: 'projects', label: 'Projects', relativePath: 'projects' },
  { key: 'clients', label: 'Clients', relativePath: 'clients' },
  { key: 'campaigns', label: 'Campaigns', relativePath: 'campaigns' },
  { key: 'control-docs', label: 'Control Center Docs', relativePath: 'zeus/control-center/docs' },
  { key: 'code-graph', label: 'Code Graph', relativePath: 'code-graph/modules' },
]

const READABLE_EXTENSIONS = new Set(['.md', '.mdx', '.txt', '.json'])

export async function getVaultSnapshot(): Promise<VaultResponse> {
  const roots = await Promise.all(
    VAULT_ROOTS.map(async (root) => {
      const absolutePath = path.join(WORKSPACE_ROOT, root.relativePath)
      return {
        key: root.key,
        label: root.label,
        absolutePath,
        exists: await exists(absolutePath),
      }
    }),
  )

  const files: Array<{ root: string; absolutePath: string }> = []
  for (const root of roots.filter((item) => item.exists)) {
    await collectFiles(root.key, root.absolutePath, files)
    if (files.length >= MAX_FILES) break
  }

  const items = (await Promise.all(files.slice(0, MAX_FILES).map(readVaultItem))).filter(
    (item): item is VaultItem => Boolean(item),
  )

  if (items.length < 25) {
    const fallback = await readSnapshotFallback()
    if (fallback) return fallback
  }

  const backlinks = buildBacklinks(items)
  const graph = buildGraph(items, backlinks)
  const bases = buildBases(items)

  return {
    generatedAt: new Date().toISOString(),
    roots,
    items,
    backlinks,
    graph,
    bases,
    commands: buildCommands(),
    agentOs: buildAgentOs(items, backlinks),
  }
}

async function readSnapshotFallback(): Promise<VaultResponse | null> {
  const snapshotPath = path.join(process.cwd(), 'public', 'vault-snapshot.json')
  try {
    const raw = await fs.readFile(snapshotPath, 'utf8')
    return JSON.parse(raw) as VaultResponse
  } catch {
    return null
  }
}

export async function publishVaultSite(rootKeys: string[] = []): Promise<{
  outputPath: string
  publicPath: string
  itemCount: number
}> {
  const snapshot = await getVaultSnapshot()
  const selectedRoots = rootKeys.length ? new Set(rootKeys) : null
  const items = selectedRoots
    ? snapshot.items.filter((item) => selectedRoots.has(item.root))
    : snapshot.items.filter((item) => ['zeus-docs', 'zeus-knowledge', 'workspace-docs'].includes(item.root))

  const outputDir = path.join(process.cwd(), 'public', 'vault-publish')
  await fs.mkdir(outputDir, { recursive: true })
  const html = renderPublishedVault(items, snapshot.generatedAt)
  await fs.writeFile(path.join(outputDir, 'index.html'), html, 'utf8')

  return {
    outputPath: outputDir,
    publicPath: '/vault-publish/index.html',
    itemCount: items.length,
  }
}

async function collectFiles(
  rootKey: string,
  directory: string,
  files: Array<{ root: string; absolutePath: string }>,
  depth = 0,
): Promise<void> {
  if (depth > 6 || files.length >= MAX_FILES) return

  let entries: Array<import('fs').Dirent>
  try {
    entries = await fs.readdir(directory, { withFileTypes: true })
  } catch {
    return
  }

  for (const entry of entries) {
    if (files.length >= MAX_FILES) return
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') continue

    const absolutePath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      await collectFiles(rootKey, absolutePath, files, depth + 1)
      continue
    }

    if (!entry.isFile()) continue
    const extension = path.extname(entry.name).toLowerCase()
    if (READABLE_EXTENSIONS.has(extension)) {
      files.push({ root: rootKey, absolutePath })
    }
  }
}

async function readVaultItem(file: { root: string; absolutePath: string }): Promise<VaultItem | null> {
  try {
    const stat = await fs.stat(file.absolutePath)
    if (stat.size > MAX_BYTES) return null

    const raw = await fs.readFile(file.absolutePath, 'utf8')
    const parsed = parseFrontmatter(raw)
    const relativePath = path.relative(WORKSPACE_ROOT, file.absolutePath)
    const name = path.basename(file.absolutePath)
    const title = parsed.frontmatter.title || inferTitle(parsed.body, name)
    const links = extractLinks(parsed.body)
    const tags = extractTags(parsed.body, parsed.frontmatter)
    const kind = inferKind(relativePath, parsed.frontmatter, title)
    const excerpt = parsed.body
      .replace(/```[\s\S]*?```/g, '')
      .replace(/[#*_>`\[\]()]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 220)
    const missingMetadata = requiredMetadata(kind).filter((field) => !parsed.frontmatter[field])

    return {
      id: stableId(relativePath),
      title,
      name,
      relativePath,
      root: file.root,
      kind,
      extension: path.extname(name).toLowerCase(),
      size: stat.size,
      updatedAt: stat.mtime.toISOString(),
      frontmatter: parsed.frontmatter,
      tags,
      links,
      excerpt,
      wordCount: parsed.body.split(/\s+/).filter(Boolean).length,
      missingMetadata,
    }
  } catch {
    return null
  }
}

function parseFrontmatter(raw: string): { frontmatter: Record<string, string>; body: string } {
  if (!raw.startsWith('---')) return { frontmatter: {}, body: raw }
  const end = raw.indexOf('\n---', 3)
  if (end === -1) return { frontmatter: {}, body: raw }

  const frontmatter: Record<string, string> = {}
  const header = raw.slice(3, end).trim()
  for (const line of header.split('\n')) {
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.+)$/)
    if (match) frontmatter[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, '')
  }

  return { frontmatter, body: raw.slice(end + 4).trim() }
}

function inferTitle(body: string, name: string): string {
  const heading = body.match(/^#\s+(.+)$/m)
  if (heading) return heading[1].trim()
  return name.replace(/\.(mdx?|txt|json)$/i, '').replace(/[-_]/g, ' ')
}

function extractLinks(body: string): string[] {
  const links = new Set<string>()
  for (const match of body.matchAll(/\[\[([^\]]+)\]\]/g)) links.add(match[1].split('|')[0].trim())
  for (const match of body.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
    const target = match[1].trim()
    if (!target.startsWith('http') && !target.startsWith('#')) links.add(target)
  }
  return Array.from(links).slice(0, 30)
}

function extractTags(body: string, frontmatter: Record<string, string>): string[] {
  const tags = new Set<string>()
  const frontmatterTags = frontmatter.tags || frontmatter.tag
  if (frontmatterTags) {
    frontmatterTags
      .replace(/[[\]]/g, '')
      .split(',')
      .map((tag) => tag.trim().replace(/^#/, ''))
      .filter(Boolean)
      .forEach((tag) => tags.add(tag))
  }
  for (const match of body.matchAll(/(^|\s)#([A-Za-z0-9_-]+)/g)) tags.add(match[2])
  return Array.from(tags).slice(0, 12)
}

function inferKind(relativePath: string, frontmatter: Record<string, string>, title: string): VaultKind {
  const declared = (frontmatter.type || frontmatter.kind || '').toLowerCase()
  const haystack = `${relativePath} ${title} ${declared}`.toLowerCase()
  if (haystack.includes('decision')) return 'decision'
  if (haystack.includes('client')) return 'client'
  if (haystack.includes('campaign')) return 'campaign'
  if (haystack.includes('lead')) return 'lead'
  if (haystack.includes('asset')) return 'asset'
  if (haystack.includes('skill')) return 'skill'
  if (haystack.includes('memory')) return 'memory'
  if (haystack.includes('knowledge')) return 'knowledge'
  if (haystack.includes('code-graph') || haystack.includes('module')) return 'code'
  if (haystack.includes('project')) return 'project'
  if (haystack.includes('docs') || haystack.includes('readme')) return 'docs'
  return 'note'
}

function buildBacklinks(items: VaultItem[]): Record<string, VaultItem[]> {
  const backlinks: Record<string, VaultItem[]> = {}
  for (const item of items) backlinks[item.id] = []

  for (const source of items) {
    for (const target of items) {
      if (source.id === target.id) continue
      const targetTokens = [target.title, target.name, target.relativePath].map(normalize)
      const matches = source.links.some((link) => targetTokens.includes(normalize(link)))
      if (matches) backlinks[target.id].push(source)
    }
  }

  return backlinks
}

function buildGraph(items: VaultItem[], backlinks: Record<string, VaultItem[]>): VaultResponse['graph'] {
  const nodes = items.slice(0, 240).map((item) => ({
    id: item.id,
    label: item.title,
    kind: item.kind,
    group: item.root,
    size: Math.max(4, Math.min(18, 4 + item.wordCount / 160 + (backlinks[item.id]?.length || 0))),
  }))
  const nodeIds = new Set(nodes.map((node) => node.id))
  const links: VaultGraphLink[] = []

  for (const target of items) {
    if (!nodeIds.has(target.id)) continue
    for (const source of backlinks[target.id] || []) {
      if (nodeIds.has(source.id)) links.push({ source: source.id, target: target.id, type: 'references' })
    }
  }

  return { nodes, links: links.slice(0, 420) }
}

function buildBases(items: VaultItem[]): VaultBase[] {
  const config: Array<{ id: string; label: string; description: string; kinds: VaultKind[] }> = [
    { id: 'projects', label: 'Projects', description: 'Active project notes, specs, and execution folders.', kinds: ['project'] },
    { id: 'clients', label: 'Clients', description: 'Client files and account context.', kinds: ['client'] },
    { id: 'campaigns', label: 'Campaigns', description: 'Outbound, content, SMS, voice, and launch campaigns.', kinds: ['campaign'] },
    { id: 'skills', label: 'Skills', description: 'Reusable assistant capabilities and implementation guides.', kinds: ['skill'] },
    { id: 'decisions', label: 'Decisions', description: 'Operator decisions, rationale, and open risks.', kinds: ['decision'] },
    { id: 'leads', label: 'Leads', description: 'Lead lists, sourcing notes, and targeting files.', kinds: ['lead'] },
    { id: 'assets', label: 'Assets', description: 'Reusable creative, docs, and system assets.', kinds: ['asset'] },
    { id: 'acquisition-targets', label: 'Acquisition Targets', description: 'Acquisition thesis and diligence material.', kinds: ['project', 'client'] },
  ]

  return config.map((base) => ({
    ...base,
    items: items
      .filter((item) => base.kinds.includes(item.kind) || item.tags.includes(base.id))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 60),
  }))
}

function buildCommands(): VaultResponse['commands'] {
  return [
    { id: 'open-vault', label: 'Open Vault', description: 'Browse memory, docs, skills, and knowledge.', href: '/vault' },
    { id: 'search-memory', label: 'Search Memory', description: 'Filter every indexed memory and note from one box.' },
    { id: 'create-daily-note', label: 'Create Daily Note', description: 'Create today’s operating log with required metadata.' },
    { id: 'generate-brief', label: 'Generate Brief', description: 'Turn selected notes into an operator brief.' },
    { id: 'add-decision', label: 'Add Decision', description: 'Capture decision, rationale, owner, downside, and review date.' },
    { id: 'launch-research', label: 'Launch Research', description: 'Start an agent research run from selected context.' },
    { id: 'create-client-file', label: 'Create Client File', description: 'Create a structured client vault folder.' },
    { id: 'publish-knowledge', label: 'Publish Knowledge Site', description: 'Generate a clean public/private knowledge site.' },
  ]
}

function buildAgentOs(items: VaultItem[], backlinks: Record<string, VaultItem[]>): VaultResponse['agentOs'] {
  const orphanedNotes = items
    .filter((item) => item.links.length === 0 && (backlinks[item.id]?.length || 0) === 0)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 12)
  const metadataDebt = items
    .filter((item) => item.missingMetadata.length > 0)
    .sort((a, b) => b.missingMetadata.length - a.missingMetadata.length)
    .slice(0, 12)
  const staleCutoff = Date.now() - 1000 * 60 * 60 * 24 * 45
  const staleItems = items
    .filter((item) => Date.parse(item.updatedAt) < staleCutoff && ['project', 'client', 'campaign', 'decision'].includes(item.kind))
    .slice(0, 12)

  return {
    strengths: [
      'Local-first knowledge substrate with Markdown files, skills, docs, code graph, and long-term memory already present.',
      'Agent-facing retrieval is stronger than Obsidian because the same corpus can drive actions, not just notes.',
      'The vault can become an operating cockpit by connecting memories, decisions, clients, campaigns, and code modules.',
    ],
    gaps: [
      'Metadata is inconsistent, which limits database-style views and autonomous routing.',
      'Backlinks exist implicitly in text but were not surfaced as operator controls.',
      'Publish flow needs approval gates before public client portals or authority pages go live.',
    ],
    nextActions: [
      'Normalize frontmatter templates for decisions, clients, campaigns, projects, and skills.',
      'Add write actions for daily notes, decisions, and client files behind approval gates.',
      'Connect GraphRAG and agent handoff tools to selected vault context.',
      'Add private/public publish profiles with redaction and review checks.',
    ],
    orphanedNotes,
    metadataDebt,
    staleItems,
  }
}

function requiredMetadata(kind: VaultKind): string[] {
  if (['decision', 'client', 'campaign', 'lead', 'project'].includes(kind)) return ['type', 'status', 'owner']
  if (kind === 'skill') return ['type', 'status']
  return []
}

function stableId(input: string): string {
  return crypto.createHash('sha1').update(input).digest('hex').slice(0, 12)
}

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/\.(mdx?|txt|json)$/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

function renderPublishedVault(items: VaultItem[], generatedAt: string): string {
  const rows = items
    .map(
      (item) => `<article>
        <div class="meta">${escapeHtml(item.kind)} · ${escapeHtml(item.relativePath)}</div>
        <h2>${escapeHtml(item.title)}</h2>
        <p>${escapeHtml(item.excerpt || 'No excerpt available.')}</p>
      </article>`,
    )
    .join('\n')

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Zeus Published Vault</title>
  <style>
    body { margin: 0; font-family: Inter, system-ui, sans-serif; background: #0b0d10; color: #edf2f7; }
    main { max-width: 980px; margin: 0 auto; padding: 48px 20px; }
    header { margin-bottom: 32px; }
    h1 { font-size: 42px; margin: 0 0 8px; }
    article { border-top: 1px solid rgba(255,255,255,.12); padding: 24px 0; }
    h2 { margin: 6px 0 10px; font-size: 22px; }
    p { color: #a8b3c7; line-height: 1.6; }
    .meta { color: #67e8f9; font-size: 12px; text-transform: uppercase; letter-spacing: .08em; }
  </style>
</head>
<body>
  <main>
    <header>
      <div class="meta">Generated ${escapeHtml(generatedAt)}</div>
      <h1>Zeus Published Vault</h1>
      <p>Selected knowledge, docs, and operating context exported from Zeus Vault.</p>
    </header>
    ${rows}
  </main>
</body>
</html>`
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}
