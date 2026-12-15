'use client'

// The proposal one-pager, outside the dashboard chrome so it prints (or saves as PDF) clean.
// Client-only: everything it shows lives in the browser (client dossier + catalog).

import dynamic from 'next/dynamic'
import { use } from 'react'
import { AuthGuard } from '@/components/shared/auth-guard'

const ProposalDocument = dynamic(() => import('@/components/proposal/ProposalDocument'), { ssr: false })

export default function ProposalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return (
    <AuthGuard>
      <ProposalDocument clientId={decodeURIComponent(id)} />
    </AuthGuard>
  )
}
