import type { ListBillsOfMaterialsQuery } from '@guardiola-foundry/shared-types'

import { BillsOfMaterialsCatalogPage } from './bills-of-materials-catalog-page'
import { BomBuilderPage } from './builder/bom-builder-page'
import { DeriveTemplateBuilder } from './builder/derive-template-builder'
import { ExistingBomBuilder } from './builder/existing-bom-builder'

export function BillsOfMaterialsWorkflow({
  billOfMaterialsId,
  derivationOriginId,
  filters,
  onCreateTemplate,
  onEdit,
  onExitBuilder,
  onFiltersChange,
  onOpenDerivationBuilder,
  screen,
}: {
  billOfMaterialsId?: string
  derivationOriginId?: string
  filters: ListBillsOfMaterialsQuery
  onCreateTemplate: () => void
  onEdit: (billOfMaterialsId: string) => void
  onExitBuilder: () => void
  onFiltersChange: (
    changes: ListBillsOfMaterialsQuery,
    options?: { replace?: boolean },
  ) => void
  onOpenDerivationBuilder: (originId: string) => void
  screen: 'builder' | 'catalog'
}) {
  if (screen === 'builder') {
    if (derivationOriginId) {
      return (
        <DeriveTemplateBuilder
          originId={derivationOriginId}
          onExit={onExitBuilder}
        />
      )
    }
    if (billOfMaterialsId) {
      return (
        <ExistingBomBuilder
          billOfMaterialsId={billOfMaterialsId}
          onDeriveTemplate={() => onOpenDerivationBuilder(billOfMaterialsId)}
          onExit={onExitBuilder}
        />
      )
    }
    return (
      <BomBuilderPage
        context={{ kind: 'template' }}
        onCancel={onExitBuilder}
        onSaved={onExitBuilder}
      />
    )
  }

  return (
    <BillsOfMaterialsCatalogPage
      filters={filters}
      onFiltersChange={onFiltersChange}
      onEdit={onEdit}
      onDeriveTemplate={onOpenDerivationBuilder}
      onCreateTemplate={onCreateTemplate}
    />
  )
}
