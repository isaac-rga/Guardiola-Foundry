import { useRef } from 'react'
import { useBlocker } from '@tanstack/react-router'
import type { UseFormReturn } from 'react-hook-form'
import { z } from 'zod'
import type {
  BillOfMaterialsDetail,
  CreateBillOfMaterialsRequest,
} from '@guardiola-foundry/shared-types'
import { createBillOfMaterialsRequestSchema } from '@guardiola-foundry/shared-validation'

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
  onSaved,
  token,
}: {
  applicationSource?: BillOfMaterialsDetail
  derivationOriginId?: string
  existing?: BillOfMaterialsDetail
  fields: Array<{ id: string }>
  form: UseFormReturn<BuilderFormValues, unknown, CreateBillOfMaterialsRequest>
  onSaved: () => void
  token: string
}) {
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
  const persistedLineIds = useRef<Map<string, string> | null>(null)
  if (persistedLineIds.current === null) {
    const initialLines = (existing ?? applicationSource)?.lines
    persistedLineIds.current = new Map(
      fields.flatMap((field, index) => {
        const id = initialLines?.[index]?.id
        return id ? [[field.id, id]] : []
      }),
    )
  }

  const blocker = useBlocker({
    shouldBlockFn: () => form.formState.isDirty && !allowNavigation.current,
    withResolver: true,
    enableBeforeUnload: form.formState.isDirty,
  })

  const submit = form.handleSubmit(async (values) => {
    try {
      const linesWithIds = () =>
        values.lines.map((line, index) => ({
          ...line,
          id: persistedLineIds.current?.get(fields[index].id) ?? null,
        }))
      if (derivationOriginId && values.kind === 'template') {
        await derivationMutation.deriveTemplate({
          name: values.name,
          productId: values.productId,
        })
      } else if (applicationSource && values.kind === 'implementation') {
        await applicationMutation.mutateAsync({
          name: values.name,
          productionOrderNumber: values.productionOrderNumber,
          lines: linesWithIds(),
        })
      } else if (existing) {
        await updateMutation.updateBillOfMaterials({
          updatedAt: existing.updatedAt,
          name: values.name,
          description: values.description,
          lines: linesWithIds(),
        })
      } else {
        await createMutation.createBillOfMaterials(values)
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
    isSaving:
      applicationMutation.isPending ||
      createMutation.isSaving ||
      derivationMutation.isSaving ||
      updateMutation.isSaving,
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
