'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/components/ui/Button'

interface ScannerHandle {
  stop: () => Promise<void>
  clear: () => void
}

export interface QRScannerProps {
  onScan: (value: string) => void
  disabled?: boolean
}

// Delivery partners can use the camera or paste a QR payload manually
export function QRScanner({ onScan, disabled = false }: QRScannerProps) {
  const scannerRef = useRef<ScannerHandle | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const [error, setError] = useState<string | null>(null)

  const stopScanning = async () => {
    const scanner = scannerRef.current
    if (!scanner) return
    try {
      await scanner.stop()
      scanner.clear()
    } catch {
      // Scanner may already be stopped after a successful decode
    } finally {
      scannerRef.current = null
      setIsScanning(false)
    }
  }

  const startScanning = async () => {
    setError(null)
    setIsScanning(true)

    try {
      const { Html5Qrcode } = await import('html5-qrcode')
      const scanner = new Html5Qrcode('messmate-qr-reader')
      scannerRef.current = scanner

      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: 220 },
        (decodedText) => {
          void stopScanning()
          onScan(decodedText)
        },
        () => {
          // Per-frame decode misses are expected while the camera focuses
        }
      )
    } catch (scanError) {
      const message = scanError instanceof Error ? scanError.message : 'Camera unavailable'
      setError(message)
      setIsScanning(false)
      toast.error('Could not start camera. Paste the QR code instead.')
    }
  }

  // Release the camera when navigating away from the delivery page
  useEffect(() => {
    return () => {
      const scanner = scannerRef.current
      if (scanner) {
        void scanner.stop().catch(() => undefined)
        scanner.clear()
      }
    }
  }, [])

  const handleManualSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = manualCode.trim()
    if (!value) {
      setError('Enter or scan a QR code first')
      return
    }
    setError(null)
    onScan(value)
  }

  return (
    <div className="space-y-4 rounded-card border border-gray-100 bg-white p-5 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">Scan student QR</h2>
          <p className="text-sm text-ink-muted">Use the camera or paste the code from the student app.</p>
        </div>
        <Button
          size="sm"
          variant={isScanning ? 'danger' : 'secondary'}
          onClick={isScanning ? () => void stopScanning() : () => void startScanning()}
          disabled={disabled}
        >
          {isScanning ? 'Stop camera' : 'Start camera'}
        </Button>
      </div>

      <div
        id="messmate-qr-reader"
        className="mx-auto min-h-44 w-full max-w-sm overflow-hidden rounded-card bg-surface-muted"
      />

      <form onSubmit={handleManualSubmit} className="flex flex-col gap-2 sm:flex-row">
        <input
          aria-label="QR code payload"
          data-testid="qr-manual-input"
          value={manualCode}
          onChange={(event) => setManualCode(event.target.value)}
          placeholder="Paste QR payload or subscription ID"
          className="min-w-0 flex-1 rounded-button border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:ring-2 focus:ring-primary/30"
          disabled={disabled}
        />
        <Button type="submit" size="sm" disabled={disabled}>
          Verify QR
        </Button>
      </form>

      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
