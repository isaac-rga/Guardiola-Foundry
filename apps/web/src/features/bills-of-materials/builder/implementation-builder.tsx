import type { BillOfMaterialsProductionOrderReference } from '@guardiola-foundry/shared-types'

import { BomBuilderPage } from './bom-builder-page'

export function ImplementationBuilder({
  onExit,
  productionOrder,
}: {
  onExit: () => void
  productionOrder: BillOfMaterialsProductionOrderReference
}) {
  return (
    <BomBuilderPage
      context={{ kind: 'implementation', productionOrder }}
      exitLabel="Back to Production Order"
      onCancel={onExit}
      onSaved={onExit}
    />
  )
}
