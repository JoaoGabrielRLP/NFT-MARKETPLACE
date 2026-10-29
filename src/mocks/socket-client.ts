import { io } from 'socket.io-client'

export function createMockSocket() {
  return io(window.location.origin, {
    path: '/socket.io/',
    transports: ['websocket'],
    autoConnect: false,
  })
}
