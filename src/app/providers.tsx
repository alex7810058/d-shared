import {QueryClientProvider} from '@tanstack/react-query'
import {type ReactNode} from 'react'

import {queryClient} from '@/shared/api'
import {Toaster} from '@/shared/ui/sonner'

export function AppProviders({children}: {children: ReactNode}) {
    return (
        <QueryClientProvider client={queryClient}>
            {children}
            <Toaster position="bottom-right" />
        </QueryClientProvider>
    )
}
