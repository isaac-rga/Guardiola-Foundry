import { useCallback, useEffect, useRef } from 'react'
import { toast } from 'sonner'

type Notice = {
  type: 'success' | 'error'
  title: string
  description?: string
  action?: { label: string; onClick: () => void }
}

export function useNotice() {
  const activeIds = useRef(new Set<string | number>())
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    const ids = activeIds.current
    return () => {
      mounted.current = false
      for (const id of ids) toast.dismiss(id)
      ids.clear()
    }
  }, [])

  return useCallback(function notify({ type, title, description, action }: Notice) {
    if (!mounted.current) return

    function dismiss() {
      activeIds.current.delete(id)
      toast.dismiss(id)
    }
    const id = toast[type](title, {
      position: 'top-center',
      className: 'app-toast',
      duration: Infinity,
      closeButton: false,
      onDismiss: () => {
        activeIds.current.delete(id)
      },
      action: action && {
        label: action.label,
        onClick: () => {
          dismiss()
          action.onClick()
        },
      },
      description: (
        <>
          {description}
          <button
            type="button"
            className="app-toast-dismiss"
            aria-label="Dismiss notification"
            onClick={dismiss}
          >
            <span
              aria-hidden="true"
              className="app-toast-countdown"
              onAnimationEnd={dismiss}
            />
          </button>
        </>
      ),
    })
    activeIds.current.add(id)
  }, [])
}
