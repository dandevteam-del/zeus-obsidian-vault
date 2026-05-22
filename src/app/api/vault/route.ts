import { NextRequest, NextResponse } from 'next/server'
import { getVaultSnapshot, publishVaultSite } from '@/lib/vault/vault-service'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const snapshot = await getVaultSnapshot()
    return NextResponse.json(snapshot)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load vault' },
      { status: 500 },
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { action?: string; roots?: string[] }
    if (body.action !== 'publish') {
      return NextResponse.json({ error: 'Unsupported vault action' }, { status: 400 })
    }

    const result = await publishVaultSite(body.roots)
    return NextResponse.json({ data: result })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to publish vault' },
      { status: 500 },
    )
  }
}
