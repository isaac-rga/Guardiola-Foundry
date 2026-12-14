import { useEffect, useRef } from 'react'
import { toast } from 'sonner'

import { BillOfMaterialsRequestError } from '../api/endpoints'

export function useBomRevisionNotice(
  base: string | undefined,
  latest: string | undefined,
  busy: boolean,
  error: Error | null,
  onReload: () => void,
) {
  const handled = useRef<Error | null>(null)
  const seen = useRef(base)
  const notice = useRef<string | number | undefined>(undefined)
  const request = useRef<(() => void) | undefined>(onReload)
  useEffect(() => {
    request.current = busy ? undefined : onReload
  }, [busy, onReload])

  useEffect(() => {
    // Save can publish the new detail to the cache before the draft accepts it.
    if (busy || !seen.current) return
    const conflict =
      error instanceof BillOfMaterialsRequestError &&
      error.currentUpdatedAt &&
      error !== handled.current
    const revision = conflict ? error.currentUpdatedAt : latest
    if (!revision) return
    if (Date.parse(revision) > Date.parse(seen.current)) seen.current = revision
    else if (!conflict) return
    if (conflict) handled.current = error
    notice.current = toast.warning(
      conflict
        ? error.message
        : 'A newer version of this Bill of Materials is available.',
      {
        id: notice.current,
        duration: Infinity,
        position: 'top-center',
        onDismiss: () => {
          notice.current = undefined
        },
        action: {
          label: 'Reload latest version',
          onClick: (event) => {
            event.preventDefault()
            request.current?.()
          },
        },
      },
    )
  }, [busy, latest, error])

  useEffect(
    () => () => {
      request.current = undefined
      if (notice.current !== undefined) toast.dismiss(notice.current)
    },
    [],
  )
}
