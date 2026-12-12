'use client'

import { Toaster } from 'react-hot-toast'

// Global toast host styled with the Swiggy-inspired palette
export function ToastProvider() {
  return (
    <Toaster
      position="top-center"
      toastOptions={{
        duration: 3500,
        style: {
          borderRadius: '8px',
          background: '#3D4152',
          color: '#FFFFFF',
          fontSize: '14px',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.16)',
        },
        success: {
          iconTheme: { primary: '#60B246', secondary: '#FFFFFF' },
        },
        error: {
          iconTheme: { primary: '#E23744', secondary: '#FFFFFF' },
        },
      }}
    />
  )
}
