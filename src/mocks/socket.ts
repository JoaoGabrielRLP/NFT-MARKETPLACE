import { toSocketIo } from '@mswjs/socket.io-binding'
import { ws } from 'msw'

const socketUrl = `${window.location.origin.replace(/^http/, 'ws')}/*`
const socketServer = ws.link(socketUrl)
const clients = new Set<(eventName: string, payload: unknown) => void>()

const socketHandler = socketServer.addEventListener('connection', (connection) => {
  const socket = toSocketIo(connection)
  const emit = (eventName: string, payload: unknown) => socket.client.emit(eventName, payload)
  clients.add(emit)
  let connected = true
  const heartbeat = window.setInterval(() => {
    if (connected) connection.client.send('2')
  }, 25_000)
  connection.client.addEventListener('message', (event) => {
    if (event.data === '2') connection.client.send('3')
  })
  connection.client.addEventListener('close', () => {
    connected = false
    window.clearInterval(heartbeat)
    clients.delete(emit)
  })
})

export function broadcastMockEvent(eventName: string, payload: unknown) {
  for (const client of clients) {
    client(eventName, payload)
  }
}

export const socketHandlers = [socketHandler]
