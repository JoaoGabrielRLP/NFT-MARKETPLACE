import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useAuth } from '@/contexts/auth-context'
import type { NftUpdatedEvent, Order, OrderUpdatedEvent } from '@/mocks/contracts'
import { createMockSocket } from '@/mocks/socket-client'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNftUpdatedEvent(value: unknown): value is NftUpdatedEvent {
  return (
    isRecord(value) &&
    typeof value.nftId === 'string' &&
    typeof value.priceEth === 'string' &&
    /^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(value.priceEth) &&
    Number.isInteger(value.availableSupply) &&
    Number(value.availableSupply) >= 0 &&
    Number.isInteger(value.version) &&
    Number(value.version) > 0
  )
}

function isOrderUpdatedEvent(value: unknown): value is OrderUpdatedEvent {
  return (
    isRecord(value) &&
    typeof value.orderId === 'string' &&
    ['pending', 'confirmed', 'rejected'].includes(String(value.status)) &&
    Number.isInteger(value.version) &&
    Number(value.version) > 0
  )
}

function findNftVersion(value: unknown, nftId: string): number {
  if (Array.isArray(value)) {
    return value.reduce((max, entry) => Math.max(max, findNftVersion(entry, nftId)), 0)
  }
  if (!isRecord(value)) return 0
  const ownVersion = value.id === nftId && typeof value.version === 'number' ? value.version : 0
  return Object.values(value).reduce<number>(
    (max, entry) => Math.max(max, findNftVersion(entry, nftId)),
    ownVersion,
  )
}

function applyNftUpdate(value: unknown, event: NftUpdatedEvent): unknown {
  if (Array.isArray(value)) return value.map((entry) => applyNftUpdate(entry, event))
  if (!isRecord(value)) return value

  const next = Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, applyNftUpdate(entry, event)]),
  )
  if (
    next.id === event.nftId &&
    typeof next.version === 'number' &&
    event.version > next.version
  ) {
    return {
      ...next,
      priceEth: event.priceEth,
      availableSupply: event.availableSupply,
      version: event.version,
    }
  }
  return next
}

export function NftRealtimeSync() {
  const queryClient = useQueryClient()
  const { user } = useAuth()

  useEffect(() => {
    const lastEventVersions = new Map<string, number>()
    const cartUserId = user?.id ?? 'guest'
    let disposed = false
    let socket: Awaited<ReturnType<typeof createMockSocket>> | undefined

    const onConnect = () => {
      queryClient.invalidateQueries({ queryKey: ['nfts'] })
      queryClient.invalidateQueries({ queryKey: ['cart', cartUserId] })
      queryClient.invalidateQueries({ queryKey: ['cart-quote', cartUserId] })
      window.dispatchEvent(new CustomEvent('nft:realtime-status', { detail: { connected: true } }))
    }

    const onConnectError = (error: Error) => {
      window.dispatchEvent(new CustomEvent('nft:realtime-status', {
        detail: { connected: false, message: error.message },
      }))
    }

    const onNftUpdated = (payload: unknown) => {
      if (!isNftUpdatedEvent(payload)) {
        console.error('Received an invalid nft.updated event payload.', payload)
        return
      }

      const cachedVersion = queryClient
        .getQueriesData({ queryKey: ['nfts'] })
        .concat(queryClient.getQueriesData({ queryKey: ['cart'] }))
        .reduce(
          (max, [, data]) => Math.max(max, findNftVersion(data, payload.nftId)),
          0,
        )
      const latestVersion = Math.max(
        cachedVersion,
        lastEventVersions.get(payload.nftId) ?? 0,
      )
      if (payload.version <= latestVersion) return

      lastEventVersions.set(payload.nftId, payload.version)
      queryClient.setQueriesData({ queryKey: ['nfts'] }, (data) =>
        applyNftUpdate(data, payload),
      )
      queryClient.setQueriesData({ queryKey: ['cart'] }, (data) =>
        applyNftUpdate(data, payload),
      )
      void queryClient.invalidateQueries({ queryKey: ['nfts'] })
      void queryClient.invalidateQueries({ queryKey: ['cart-quote'] })
      window.dispatchEvent(new CustomEvent('nft:updated', { detail: payload }))
    }

    const onOrderUpdated = (payload: unknown) => {
      if (!isOrderUpdatedEvent(payload)) {
        console.error('Received an invalid order.updated event payload.', payload)
        return
      }

      const cachedOrder = queryClient.getQueryData<{ order?: { version?: number } }>(
        ['order', payload.orderId],
      )?.order
      const latestVersion = Math.max(
        cachedOrder?.version ?? 0,
        lastEventVersions.get(payload.orderId) ?? 0,
      )
      if (payload.version <= latestVersion) return

      lastEventVersions.set(payload.orderId, payload.version)
      queryClient.setQueryData<{ order: Order } | undefined>(
        ['order', payload.orderId],
        (current) => current?.order
          ? {
              ...current,
              order: {
                ...current.order,
                status: payload.status,
                version: payload.version,
              },
            }
          : current,
      )
      if (payload.status === 'confirmed') {
        void queryClient.invalidateQueries({ queryKey: ['cart', cartUserId] })
        void queryClient.invalidateQueries({ queryKey: ['checkout-quote', cartUserId] })
      }
      void queryClient.invalidateQueries({ queryKey: ['order-recovery'] })
      window.dispatchEvent(new CustomEvent('order:updated', { detail: payload }))
    }

    void createMockSocket()
      .then((createdSocket) => {
        if (disposed) {
          createdSocket.disconnect()
          return
        }

        socket = createdSocket
        socket.on('connect', onConnect)
        socket.on('connect_error', onConnectError)
        socket.on('nft.updated', onNftUpdated)
        socket.on('order.updated', onOrderUpdated)
        socket.connect()
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        console.error('Unable to initialize the mock realtime connection.', error)
        window.dispatchEvent(new CustomEvent('nft:realtime-status', {
          detail: { connected: false, message },
        }))
      })

    return () => {
      disposed = true
      socket?.off('connect', onConnect)
      socket?.off('connect_error', onConnectError)
      socket?.off('nft.updated', onNftUpdated)
      socket?.off('order.updated', onOrderUpdated)
      socket?.disconnect()
      lastEventVersions.clear()
    }
  }, [queryClient, user?.id])

  return null
}
