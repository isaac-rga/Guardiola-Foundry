import { useRef, useState } from 'react'
import { useBlocker } from '@tanstack/react-router'
import type { UseFormReturn } from 'react-hook-form'
import { z } from 'zod'
import type {
  BillOfMaterialsDetail,
  CreateBillOfMaterialsRequest,
} from '@guardiola-foundry/shared-types'
import { createBillOfMaterialsRequestSchema } from '@guardiola-foundry/shared-validation'

import { useAppShell } from '@/features/app-shell/authenticated-app-shell'
import {
  useApplyBillOfMaterialsTemplate,
  useCreateBillOfMaterials,
  useDeriveBillOfMaterialsTemplate,
  useUpdateBillOfMaterials,
} from '../api/bills-of-materials'
import { BillOfMaterialsRequestError } from '../api/endpoints'

type BuilderFormValues = z.input<typeof createBillOfMaterialsRequestSchema>

export function useBomBuilderPersistence({
  applicationSource,
  derivationOriginId,
  existing,
  fields,
  form,
  onReload,
  onSaved,
  token,
}: {
  applicationSource?: BillOfMaterialsDetail
  derivationOriginId?: string
  existing?: BillOfMaterialsDetail
  fields: Array<{ id: string }>
  form: UseFormReturn<BuilderFormValues, unknown, CreateBillOfMaterialsRequest>
  onReload?: () => Promise<boolean>
  onSaved: (saved?: BillOfMaterialsDetail) => void
  token: string
}) {
  const { notify } = useAppShell()
  const applicationMutation = useApplyBillOfMaterialsTemplate(
    token,
    applicationSource?.id ?? '',
  )
  const createMutation = useCreateBillOfMaterials(token)
  const derivationMutation = useDeriveBillOfMaterialsTemplate(
    token,
    derivationOriginId ?? '',
  )
  const updateMutation = useUpdateBillOfMaterials(token, existing?.id ?? '')
  const allowNavigation = useRef(false)
  const [persistedLineIds] = useState(() => {
    const initialLines = (existing ?? applicationSource)?.lines
    return new Map(
      fields.flatMap((field, index) => {
        const id = initialLines?.[index]?.id
        return id ? [[field.id, id] as const] : []
      }),
    )
  })
  // Replacing a line with an identical copy changes its ID but not its form values.
  const lineIds = fields.map((field) => persistedLineIds.get(field.id) ?? null)
  const isDirty =
    form.formState.isDirty ||
    (existing !== undefined &&
      (lineIds.length !== existing.lines.length ||
        lineIds.some((id, index) => id !== existing.lines[index].id)))

  const [reloadState, setReloadState] = useState<'idle' | 'pending' | 'failed'>(
    'idle',
  )
  const reload = async () => {
    if (!onReload) return
    setReloadState('pending')
    if (!(await onReload())) setReloadState('failed')
  }

  const blocker = useBlocker({
    shouldBlockFn: () => isDirty && !allowNavigation.current,
    withResolver: true,
    enableBeforeUnload: isDirty,
  })

  const submit = form.handleSubmit(async (values) => {
    try {
      const linesWithIds = () =>
        values.lines.map((line, index) => ({
          ...line,
          id: lineIds[index],
        }))
      let saved: BillOfMaterialsDetail
      if (derivationOriginId && values.kind === 'template') {
        saved = await derivationMutation.deriveTemplate({
          name: values.name,
          productId: values.productId,
        })
      } else if (applicationSource && values.kind === 'implementation') {
        saved = await applicationMutation.mutateAsync({
          name: values.name,
          productionOrderNumber: values.productionOrderNumber,
          lines: linesWithIds(),
        })
      } else if (existing) {
        saved = await updateMutation.updateBillOfMaterials({
          updatedAt: existing.updatedAt,
          name: values.name,
          description: values.description,
          lines: linesWithIds(),
        })
      } else {
        saved = await createMutation.createBillOfMaterials(values)
      }
      const kind = saved.kind === 'template' ? 'Template' : 'Implementation'
      notify({
        type: 'success',
        title: `BOM ${kind} ${saved.name} ${existing ? 'saved' : 'created'}.`,
      })
      if (existing) {
        onSaved(saved)
        return
      }
      form.reset(values)
      allowNavigation.current = true
      onSaved()
    } catch (error) {
      if (error instanceof BillOfMaterialsRequestError) {
        applyServerFieldErrors(form, error.fieldErrors)
      }
      // The mutation error is visible while the unsaved draft remains in place.
    }
  })

  return {
    blocker,
    discardDraft: (onExit: () => void) => {
      allowNavigation.current = true
      onExit()
    },
    isDirty,
    reload,
    reloading: reloadState === 'pending',
    reloadFailed: reloadState === 'failed',
    isSaving:
      form.formState.isSubmitting ||
      applicationMutation.isPending ||
      createMutation.isSaving ||
      derivationMutation.isSaving ||
      updateMutation.isSaving,
    submittedName:
      derivationMutation.submittedName ?? createMutation.submittedName,
    saveError:
      applicationMutation.error ??
      derivationMutation.saveError ??
      updateMutation.saveError ??
      createMutation.saveError,
    submit,
  }
}

function applyServerFieldErrors(
  form: UseFormReturn<BuilderFormValues, unknown, CreateBillOfMaterialsRequest>,
  fieldErrors: Record<string, string[]>,
) {
  Object.entries(fieldErrors).forEach(([field, messages]) => {
    if (!messages[0]) return
    if (field === 'name') {
      form.setError('name', { message: messages[0] })
      return
    }
    const match = /^lines\.(\d+)\.(patternSetId|materialId)$/.exec(field)
    if (match) {
      form.setError(
        `lines.${Number(match[1])}.${match[2] as 'patternSetId' | 'materialId'}`,
        { message: messages[0] },
      )
    }
  })
}
