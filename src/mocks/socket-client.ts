import type { Socket } from 'socket.io-client'

export async function createMockSocket(): Promise<Socket> {
  const { io } = await import('socket.io-client')
  return io(window.location.origin, {
    path: '/socket.io/',
    transports: ['websocket'],
    autoConnect: false,
  })
}
