import { createFileRoute, redirect } from '@tanstack/react-router'

import { HomePage } from '@/features/home/home-page'
import { bootstrapCurrentAuthSession } from '@/lib/auth/current-auth-session'

export const Route = createFileRoute('/')({
  beforeLoad: async () => {
    if (await bootstrapCurrentAuthSession()) {
      throw redirect({ to: '/app', replace: true })
    }
  },
  component: HomePage,
})
