'use client'

import type { ReactNode } from 'react'
import { SWRConfig } from 'swr'

export function SWRProvider({ children }: { children: ReactNode }) {
  return (
    <SWRConfig
      value={{
        dedupingInterval: 5000,
        keepPreviousData: true,
        revalidateOnFocus: false,
        errorRetryCount: 1,
      }}
    >
      {children}
    </SWRConfig>
  )
}
