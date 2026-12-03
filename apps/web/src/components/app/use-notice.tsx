import { useEffect, useId, useRef } from 'react'
import { toast } from 'sonner'

type Notice = {
  type: 'success' | 'error'
  title: string
  description?: string
  action?: { label: string; onClick: () => void }
}

export function useNotice() {
  const id = useId()
  const sequence = useRef(0)
  useEffect(
    () => () => {
      toast.dismiss(id)
    },
    [id],
  )

  return function notify({ type, title, description, action }: Notice) {
    sequence.current++
    const duration = type === 'error' || action ? '8s' : '4s'

    toast[type](title, {
      id,
      position: 'top-center',
      className: 'app-toast',
      duration: Infinity,
      closeButton: false,
      action,
      description: (
        <>
          {description}
          <button
            type="button"
            className="app-toast-dismiss"
            aria-label="Dismiss notification"
            onClick={() => toast.dismiss(id)}
          >
            <span
              key={sequence.current}
              aria-hidden="true"
              className="app-toast-countdown"
              style={{ animationDuration: duration }}
              onAnimationEnd={() => toast.dismiss(id)}
            />
          </button>
        </>
      ),
    })
  }
}
