import { delay, HttpResponse } from 'msw'
import type { MockScenario, MockScenarioMode } from './contracts'

const STORAGE_KEY = 'nft-marketplace:mock-scenario'
const modes: MockScenarioMode[] = [
  'normal',
  'latency',
  'timeout',
  'offline',
  'http-4xx',
  'http-5xx',
]

function isScenario(value: unknown): value is MockScenario {
  if (typeof value !== 'object' || value === null) return false
  const scenario = value as Partial<MockScenario>
  return (
    typeof scenario.mode === 'string' &&
    modes.includes(scenario.mode as MockScenarioMode) &&
    typeof scenario.latencyMs === 'number' &&
    Number.isInteger(scenario.latencyMs) &&
    scenario.latencyMs >= 0 &&
    scenario.latencyMs <= 60_000
  )
}

export function getMockScenario(): MockScenario {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored) {
    try {
      const parsed: unknown = JSON.parse(stored)
      if (isScenario(parsed)) return parsed
      console.error(`Invalid mock scenario stored at "${STORAGE_KEY}".`)
    } catch (error) {
      console.error('Unable to parse the stored mock scenario.', error)
    }
  }

  const envMode = import.meta.env.VITE_MOCK_SCENARIO || 'normal'
  const envLatency = Number(import.meta.env.VITE_MOCK_LATENCY_MS || 0)
  const envScenario = { mode: envMode, latencyMs: envLatency }

  if (isScenario(envScenario)) return envScenario
  console.error('Invalid mock scenario environment configuration.', envScenario)
  return { mode: 'normal', latencyMs: 0 }
}

export function setMockScenario(scenario: MockScenario) {
  if (!isScenario(scenario)) {
    throw new TypeError('Invalid mock scenario configuration.')
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(scenario))
}

export function clearMockScenario() {
  localStorage.removeItem(STORAGE_KEY)
}

export async function withMockScenario<T extends Response>(
  request: Request,
  operation: () => Promise<T>,
): Promise<T | Response> {
  const headerScenario = request.headers.get('x-mock-scenario')
  const scenario = headerScenario
    ? { ...getMockScenario(), mode: headerScenario }
    : getMockScenario()

  if (!isScenario(scenario)) {
    return HttpResponse.json(
      {
        error: {
          code: 'INVALID_MOCK_SCENARIO',
          message: 'A configuracao de cenario de mock e invalida.',
        },
      },
      { status: 500 },
    )
  }

  if (scenario.mode === 'timeout') {
    if (request.signal.aborted) return HttpResponse.error()
    const outcome = await new Promise<'elapsed' | 'aborted'>((resolve) => {
      const timer = setTimeout(() => {
        request.signal.removeEventListener('abort', onAbort)
        resolve('elapsed')
      }, 30_000)
      const onAbort = () => {
        clearTimeout(timer)
        resolve('aborted')
      }
      request.signal.addEventListener('abort', onAbort, { once: true })
    })
    if (outcome === 'aborted') return HttpResponse.error()
  }

  if (scenario.mode === 'offline') {
    return HttpResponse.error()
  }

  if (scenario.mode === 'http-4xx' || scenario.mode === 'http-5xx') {
    const status = scenario.mode === 'http-4xx' ? 400 : 503
    return HttpResponse.json(
      {
        error: {
          code: scenario.mode === 'http-4xx' ? 'MOCK_CLIENT_ERROR' : 'MOCK_SERVER_ERROR',
          message: 'Falha de rede configurada para teste.',
        },
      },
      { status },
    )
  }

  if (scenario.mode === 'latency' || scenario.latencyMs > 0) {
    await delay(scenario.latencyMs)
  }

  return operation()
}
