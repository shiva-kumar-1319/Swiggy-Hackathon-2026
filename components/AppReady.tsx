'use client'

import { useEffect } from 'react'

// Marks the document as hydrated so E2E tests wait for event handlers
export function AppReady() {
  useEffect(() => {
    document.body.dataset.hydrated = 'true'
    return () => {
      delete document.body.dataset.hydrated
    }
  }, [])

  return null
}
