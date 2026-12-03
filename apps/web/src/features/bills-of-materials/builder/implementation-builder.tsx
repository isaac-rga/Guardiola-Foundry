import type {
  BillOfMaterialsDetail,
  BillOfMaterialsProductionOrderReference,
} from '@guardiola-foundry/shared-types'

import { BomBuilderPage } from './bom-builder-page'

export function ImplementationBuilder({
  onExit,
  productionOrder,
  template,
}: {
  onExit: () => void
  productionOrder: BillOfMaterialsProductionOrderReference
  template?: BillOfMaterialsDetail
}) {
  return (
    <BomBuilderPage
      context={{
        kind: 'implementation',
        productionOrder,
        sourceBillOfMaterials: template,
      }}
      exitLabel="Back to Production Order"
      onCancel={onExit}
      onSaved={onExit}
    />
  )
}
