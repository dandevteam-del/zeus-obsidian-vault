'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Boxes,
  BrainCircuit,
  CheckCircle2,
  CircleDot,
  Command,
  Database,
  ExternalLink,
  FileText,
  GitBranch,
  Globe,
  Link2,
  Network,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import type { VaultResponse, VaultItem, VaultBase } from '@/lib/vault/vault-service'

const bp = ''

const kindColors: Record<string, string> = {
  memory: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200',
  knowledge: 'border-blue-400/30 bg-blue-400/10 text-blue-200',
  docs: 'border-slate-400/30 bg-slate-400/10 text-slate-200',
  skill: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  project: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  decision: 'border-fuchsia-400/30 bg-fuchsia-400/10 text-fuchsia-200',
  client: 'border-indigo-400/30 bg-indigo-400/10 text-indigo-200',
  campaign: 'border-rose-400/30 bg-rose-400/10 text-rose-200',
  lead: 'border-lime-400/30 bg-lime-400/10 text-lime-200',
  asset: 'border-orange-400/30 bg-orange-400/10 text-orange-200',
  code: 'border-violet-400/30 bg-violet-400/10 text-violet-200',
  note: 'border-white/15 bg-white/5 text-white/80',
}

type ViewMode = 'vault' | 'graph' | 'canvas' | 'bases' | 'publish'

export default function VaultPage() {
  const [data, setData] = useState<VaultResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<ViewMode>('vault')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [publishResult, setPublishResult] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch(`${bp}/api/vault`)
      .then((res) => {
        if (!res.ok) throw new Error(`Vault API returned ${res.status}`)
        return res.json()
      })
      .then((snapshot: VaultResponse) => {
        if (cancelled) return
        setData(snapshot)
        setSelectedId(snapshot.items[0]?.id ?? null)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const filteredItems = useMemo(() => {
    if (!data) return []
    const needle = query.trim().toLowerCase()
    if (!needle) return data.items
    return data.items.filter((item) => {
      const text = `${item.title} ${item.relativePath} ${item.kind} ${item.tags.join(' ')} ${item.excerpt}`.toLowerCase()
      return text.includes(needle)
    })
  }, [data, query])

  const selected = filteredItems.find((item) => item.id === selectedId) ?? filteredItems[0] ?? null

  async function publishVault() {
    setPublishResult('Publishing selected docs and knowledge roots...')
    const res = await fetch(`${bp}/api/vault`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'publish', roots: ['zeus-docs', 'zeus-knowledge', 'workspace-docs'] }),
    })
    const payload = await res.json()
    if (!res.ok) {
      setPublishResult(payload.error || 'Publish failed')
      return
    }
    setPublishResult(`Published ${payload.data.itemCount} items to ${payload.data.publicPath}`)
  }

  return (
      <div className="min-h-screen bg-[#07090d] px-4 py-6 text-white sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
        <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-cyan-300">
              <BrainCircuit className="h-4 w-4" />
              Zeus Vault
            </div>
            <h1 className="text-4xl font-bold tracking-tight">Agentic Knowledge OS</h1>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-white/60">
              Local-first Markdown, backlinks, bases, graph, canvas planning, and publish controls for an autonomous agent operating system.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex items-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 hover:bg-white/10"
            >
              <Command className="h-4 w-4" />
              Command
            </button>
            <button
              onClick={publishVault}
              className="flex items-center gap-2 rounded-md bg-cyan-400 px-3 py-2 text-sm font-semibold text-black hover:bg-cyan-300"
            >
              <Globe className="h-4 w-4" />
              Publish Preview
            </button>
          </div>
        </header>

        {loading && <StateCard title="Indexing vault" body="Reading memory, docs, skills, knowledge, and code graph files." />}
        {error && <StateCard title="Vault unavailable" body={error} tone="danger" />}

        {data && (
          <>
            <section className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <Metric icon={FileText} label="Indexed files" value={data.items.length.toLocaleString()} />
              <Metric icon={Link2} label="Backlink edges" value={Object.values(data.backlinks).reduce((sum, links) => sum + links.length, 0).toLocaleString()} />
              <Metric icon={Database} label="Bases" value={data.bases.length.toString()} />
              <Metric icon={Network} label="Graph nodes" value={data.graph.nodes.length.toLocaleString()} />
            </section>

            <section className="mb-6 rounded-lg border border-white/10 bg-[#111]/80 p-4">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <div className="relative max-w-2xl flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-white/35" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search notes, decisions, campaigns, clients, skills..."
                    className="w-full rounded-md border border-white/10 bg-black/40 py-2 pl-9 pr-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-cyan-400/60"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    ['vault', 'Vault', Boxes],
                    ['graph', 'Graph', GitBranch],
                    ['canvas', 'Canvas', CircleDot],
                    ['bases', 'Bases', Database],
                    ['publish', 'Publish', Globe],
                  ].map(([id, label, Icon]) => (
                    <button
                      key={id as string}
                      onClick={() => setMode(id as ViewMode)}
                      className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm ${
                        mode === id ? 'bg-white text-black' : 'border border-white/10 bg-white/5 text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {label as string}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {mode === 'vault' && <VaultBrowser data={data} items={filteredItems} selected={selected} onSelect={setSelectedId} />}
            {mode === 'graph' && <GraphView data={data} />}
            {mode === 'canvas' && <CanvasView data={data} />}
            {mode === 'bases' && <BasesView bases={data.bases} onSelect={setSelectedId} />}
            {mode === 'publish' && <PublishView data={data} publishResult={publishResult} onPublish={publishVault} />}

            {paletteOpen && <CommandPalette data={data} onClose={() => setPaletteOpen(false)} setQuery={setQuery} setMode={setMode} />}
          </>
        )}
        </div>
      </div>
  )
}

function VaultBrowser({
  data,
  items,
  selected,
  onSelect,
}: {
  data: VaultResponse
  items: VaultItem[]
  selected: VaultItem | null
  onSelect: (id: string) => void
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
      <div className="rounded-lg border border-white/10 bg-[#111]/80">
        <div className="border-b border-white/10 p-3 text-xs uppercase tracking-[0.18em] text-white/45">Vault tree</div>
        <div className="max-h-[70vh] overflow-auto p-2">
          {items.map((item) => (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              className={`mb-1 w-full rounded-md p-3 text-left transition ${
                selected?.id === item.id ? 'bg-cyan-400/15 ring-1 ring-cyan-300/30' : 'hover:bg-white/5'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="line-clamp-1 text-sm font-medium text-white/90">{item.title}</span>
                <KindBadge kind={item.kind} />
              </div>
              <div className="mt-1 line-clamp-1 text-xs text-white/35">{item.relativePath}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-white/10 bg-[#111]/80 p-5">
        {selected ? (
          <>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <KindBadge kind={selected.kind} />
                <h2 className="mt-3 text-2xl font-semibold">{selected.title}</h2>
                <p className="mt-1 text-xs text-white/40">{selected.relativePath}</p>
              </div>
              <div className="rounded-md border border-white/10 bg-black/30 px-3 py-2 text-right text-xs text-white/50">
                <div>{selected.wordCount.toLocaleString()} words</div>
                <div>{new Date(selected.updatedAt).toLocaleDateString()}</div>
              </div>
            </div>
            <p className="mb-5 rounded-md border border-white/10 bg-black/25 p-4 text-sm leading-6 text-white/70">{selected.excerpt || 'No preview available.'}</p>
            <div className="grid gap-4 lg:grid-cols-3">
              <DetailPanel title="Backlinks" items={(data.backlinks[selected.id] || []).map((item) => item.title)} empty="No inbound references yet." />
              <DetailPanel title="Links" items={selected.links} empty="No outbound links yet." />
              <DetailPanel title="Metadata Debt" items={selected.missingMetadata} empty="Metadata looks usable." />
            </div>
          </>
        ) : (
          <StateCard title="No file selected" body="Choose a note from the vault tree." />
        )}
      </div>
    </div>
  )
}

function GraphView({ data }: { data: VaultResponse }) {
  const nodes = data.graph.nodes.slice(0, 64)
  const radius = 270
  return (
    <div className="rounded-lg border border-white/10 bg-[#111]/80 p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Operator Graph</h2>
          <p className="mt-1 text-sm text-white/50">Projects, skills, memory, docs, decisions, campaigns, and code modules as one system.</p>
        </div>
        <Network className="h-5 w-5 text-cyan-300" />
      </div>
      <div className="relative h-[620px] overflow-hidden rounded-lg border border-white/10 bg-black">
        <svg className="absolute inset-0 h-full w-full" viewBox="-360 -320 720 640">
          {nodes.map((node, index) => {
            const angle = (Math.PI * 2 * index) / nodes.length
            const x = Math.cos(angle) * radius * (0.45 + (index % 5) * 0.1)
            const y = Math.sin(angle) * radius * (0.45 + (index % 4) * 0.12)
            return (
              <g key={node.id}>
                <circle cx={x} cy={y} r={Math.min(18, node.size + 4)} className="fill-cyan-300/20 stroke-cyan-200/50" />
                <text x={x + 18} y={y + 4} className="fill-white/70 text-[10px]">
                  {node.label.slice(0, 34)}
                </text>
              </g>
            )
          })}
          {nodes.slice(0, 40).map((node, index) => {
            const angle = (Math.PI * 2 * index) / nodes.length
            const nextAngle = (Math.PI * 2 * ((index + 7) % nodes.length)) / nodes.length
            return (
              <line
                key={`${node.id}-edge`}
                x1={Math.cos(angle) * radius * (0.45 + (index % 5) * 0.1)}
                y1={Math.sin(angle) * radius * (0.45 + (index % 4) * 0.12)}
                x2={Math.cos(nextAngle) * radius * (0.45 + (((index + 7) % nodes.length) % 5) * 0.1)}
                y2={Math.sin(nextAngle) * radius * (0.45 + (((index + 7) % nodes.length) % 4) * 0.12)}
                className="stroke-white/10"
              />
            )
          })}
        </svg>
      </div>
    </div>
  )
}

function CanvasView({ data }: { data: VaultResponse }) {
  const cards = [
    { title: 'Deal Maps', body: 'Connect acquisition targets, diligence notes, risks, operators, and finance constraints.', icon: ShieldCheck },
    { title: 'AI Assistant Frameworks', body: 'Map assistant roles, memory, tools, channels, approval gates, and replacement economics.', icon: BrainCircuit },
    { title: 'Sales Process Maps', body: 'Lay out diagnostic questions, consequence paths, objections, proofs, and follow-up assets.', icon: GitBranch },
    { title: 'Agent Network Maps', body: 'See agents, skills, tasks, handoffs, permissions, and current operating state.', icon: Network },
  ]
  return (
    <div className="rounded-lg border border-white/10 bg-[#111]/80 p-5">
      <h2 className="text-xl font-semibold">Canvas System</h2>
      <p className="mt-1 text-sm text-white/50">Built for operator thinking: money, risk, agents, projects, and execution maps.</p>
      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.title} className="min-h-48 rounded-lg border border-white/10 bg-black/30 p-4">
            <card.icon className="mb-4 h-5 w-5 text-cyan-300" />
            <h3 className="font-semibold">{card.title}</h3>
            <p className="mt-2 text-sm leading-6 text-white/55">{card.body}</p>
          </div>
        ))}
      </div>
      <div className="mt-5 rounded-lg border border-cyan-300/20 bg-cyan-300/10 p-4 text-sm leading-6 text-cyan-50">
        Next implementation layer: persist canvas boards as Markdown-adjacent JSON files and let agents attach evidence, tasks, and decisions to each node.
        Current indexed corpus: {data.items.length.toLocaleString()} files.
      </div>
    </div>
  )
}

function BasesView({ bases, onSelect }: { bases: VaultBase[]; onSelect: (id: string) => void }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {bases.map((base) => (
        <div key={base.id} className="rounded-lg border border-white/10 bg-[#111]/80 p-4">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">{base.label}</h2>
              <p className="mt-1 text-xs text-white/45">{base.description}</p>
            </div>
            <span className="rounded-full border border-white/10 px-2 py-1 text-xs text-white/50">{base.items.length}</span>
          </div>
          <div className="overflow-hidden rounded-md border border-white/10">
            {base.items.slice(0, 8).map((item) => (
              <button key={item.id} onClick={() => onSelect(item.id)} className="grid w-full grid-cols-[1fr_120px_90px] gap-3 border-b border-white/10 px-3 py-2 text-left text-xs last:border-b-0 hover:bg-white/5">
                <span className="line-clamp-1 text-white/80">{item.title}</span>
                <span className="line-clamp-1 text-white/35">{item.root}</span>
                <span className="text-white/35">{new Date(item.updatedAt).toLocaleDateString()}</span>
              </button>
            ))}
            {base.items.length === 0 && <div className="px-3 py-8 text-center text-xs text-white/35">No matching files yet.</div>}
          </div>
        </div>
      ))}
    </div>
  )
}

function PublishView({ data, publishResult, onPublish }: { data: VaultResponse; publishResult: string | null; onPublish: () => void }) {
  return (
    <div className="rounded-lg border border-white/10 bg-[#111]/80 p-5">
      <h2 className="text-xl font-semibold">Publish Control</h2>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-white/50">
        Generate clean static knowledge sites from approved folders. This is the base for client portals, internal playbooks, and public authority libraries.
      </p>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {data.roots.map((root) => (
          <div key={root.key} className="rounded-lg border border-white/10 bg-black/30 p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-medium">{root.label}</h3>
              {root.exists ? <CheckCircle2 className="h-4 w-4 text-emerald-300" /> : <CircleDot className="h-4 w-4 text-white/25" />}
            </div>
            <p className="mt-2 break-all text-xs leading-5 text-white/40">{root.absolutePath}</p>
          </div>
        ))}
      </div>
      <button onClick={onPublish} className="mt-5 rounded-md bg-cyan-400 px-4 py-2 text-sm font-semibold text-black hover:bg-cyan-300">
        Generate Knowledge Site Preview
      </button>
      {publishResult && <div className="mt-4 rounded-md border border-cyan-300/20 bg-cyan-300/10 p-3 text-sm text-cyan-50">{publishResult}</div>}
    </div>
  )
}

function CommandPalette({
  data,
  onClose,
  setQuery,
  setMode,
}: {
  data: VaultResponse
  onClose: () => void
  setQuery: (query: string) => void
  setMode: (mode: ViewMode) => void
}) {
  return (
    <div className="fixed inset-0 z-[100] bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="mx-auto mt-24 max-w-2xl overflow-hidden rounded-lg border border-white/10 bg-[#111]" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <Command className="h-4 w-4 text-cyan-300" />
          <span className="text-sm text-white/70">Zeus command palette</span>
        </div>
        <div className="p-2">
          {data.commands.map((command) => (
            <button
              key={command.id}
              onClick={() => {
                if (command.id.includes('publish')) setMode('publish')
                if (command.id.includes('search')) setQuery('')
                onClose()
              }}
              className="w-full rounded-md p-3 text-left hover:bg-white/5"
            >
              <div className="text-sm font-medium">{command.label}</div>
              <div className="mt-1 text-xs text-white/45">{command.description}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function Metric({ icon: Icon, label, value }: { icon: typeof FileText; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-[#111]/80 p-4">
      <Icon className="mb-4 h-5 w-5 text-cyan-300" />
      <div className="text-2xl font-bold">{value}</div>
      <div className="mt-1 text-xs uppercase tracking-[0.16em] text-white/40">{label}</div>
    </div>
  )
}

function KindBadge({ kind }: { kind: string }) {
  return <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wide ${kindColors[kind] || kindColors.note}`}>{kind}</span>
}

function DetailPanel({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/25 p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <div className="space-y-2">
        {items.length > 0 ? items.slice(0, 8).map((item) => <div key={item} className="rounded border border-white/10 px-2 py-1 text-xs text-white/55">{item}</div>) : <div className="text-xs text-white/35">{empty}</div>}
      </div>
    </div>
  )
}

function StateCard({ title, body, tone = 'default' }: { title: string; body: string; tone?: 'default' | 'danger' }) {
  return (
    <div className={`rounded-lg border p-5 ${tone === 'danger' ? 'border-red-400/30 bg-red-400/10' : 'border-white/10 bg-[#111]/80'}`}>
      <Sparkles className="mb-3 h-5 w-5 text-cyan-300" />
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-white/55">{body}</p>
    </div>
  )
}
