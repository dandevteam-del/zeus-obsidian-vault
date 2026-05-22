import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Zeus Obsidian Vault',
  description: 'A local-first Obsidian-style vault UI for Zeus operator memory.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
