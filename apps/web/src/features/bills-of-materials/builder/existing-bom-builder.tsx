import { useState } from 'react'
import type { BillOfMaterialsDetail } from '@guardiola-foundry/shared-types'

import { Button } from '@/components/ui/button'
import { useAppShell } from '@/features/app-shell/authenticated-app-shell'
import { useBillOfMaterials } from '../api/bills-of-materials'
import { BomBuilderPage } from './bom-builder-page'

export function ExistingBomBuilder({
  billOfMaterialsId,
  onDeriveTemplate,
  onExit,
}: {
  billOfMaterialsId: string
  onDeriveTemplate: () => void
  onExit: () => void
}) {
  const { session } = useAppShell()
  const billOfMaterialsQuery = useBillOfMaterials(
    session.token,
    billOfMaterialsId,
  )

  if (billOfMaterialsQuery.isLoading) {
    return (
      <p className="text-sm text-muted-foreground">
        Loading Bill of Materials...
      </p>
    )
  }
  if (!billOfMaterialsQuery.data) {
    return (
      <div className="space-y-4">
        <p role="alert">
          {billOfMaterialsQuery.error?.message ??
            'Bill of Materials details are unavailable.'}
        </p>
        <Button onClick={onExit} type="button" variant="link">
          Back to catalog
        </Button>
      </div>
    )
  }

  return (
    <OpenBomDraft
      key={billOfMaterialsId}
      latest={billOfMaterialsQuery.data}
      onDeriveTemplate={onDeriveTemplate}
      onExit={onExit}
      reload={async () => {
        const result = await billOfMaterialsQuery.refetch()
        return result.isSuccess ? result.data : undefined
      }}
    />
  )
}

function OpenBomDraft({
  latest,
  onDeriveTemplate,
  onExit,
  reload,
}: {
  latest: BillOfMaterialsDetail
  onDeriveTemplate: () => void
  onExit: () => void
  reload: () => Promise<BillOfMaterialsDetail | undefined>
}) {
  const [draft, setDraft] = useState({ detail: latest, generation: 0 })
  const accept = (detail?: BillOfMaterialsDetail) => {
    if (!detail || detail.id !== latest.id) return
    setDraft((current) =>
      current === draft
        ? { detail, generation: draft.generation + 1 }
        : current,
    )
  }
  const billOfMaterials = {
    ...draft.detail,
    readOnlyReason: latest.readOnlyReason,
    deletedAt: latest.deletedAt,
  }
  const context =
    billOfMaterials.kind === 'template'
      ? ({ kind: 'template' } as const)
      : ({
          kind: 'implementation',
          productionOrder: billOfMaterials.productionOrder!,
        } as const)

  return (
    <BomBuilderPage
      key={draft.generation}
      context={context}
      existing={billOfMaterials}
      latestRevision={latest.updatedAt}
      onCancel={onExit}
      onDeriveTemplate={
        billOfMaterials.kind === 'implementation' && !billOfMaterials.deletedAt
          ? onDeriveTemplate
          : undefined
      }
      onReload={async () => {
        const detail = await reload()
        if (!detail) return false
        accept(detail)
        return true
      }}
      onSaved={accept}
    />
  )
}
