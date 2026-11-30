import { useCallback, useEffect, useState } from 'react'
import type { Body, OwnedItem } from '../../../shared/avatar.js'
import { getEquipment, setEquipped } from '../../api.js'

export interface Equipment {
  items: OwnedItem[] | null
  body: Body
  error: string | null
  busy: boolean
  change: (id: string, equipped: boolean) => Promise<void>
}

const messageOf = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason))

export function useEquipment(): Equipment {
  const [items, setItems] = useState<OwnedItem[] | null>(null)
  const [body, setBody] = useState<Body>('male')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    getEquipment()
      .then((payload) => {
        if (!live) return
        setItems(payload.items)
        setBody(payload.body)
      })
      .catch((reason: unknown) => live && setError(messageOf(reason)))
    return () => {
      live = false
    }
  }, [])

  const change = useCallback(async (id: string, equipped: boolean) => {
    setBusy(true)
    setError(null)
    try {
      const payload = await setEquipped(id, equipped)
      setItems(payload.items)
      setBody(payload.body)
    } catch (reason: unknown) {
      setError(messageOf(reason))
    } finally {
      setBusy(false)
    }
  }, [])

  return { items, body, error, busy, change }
}
