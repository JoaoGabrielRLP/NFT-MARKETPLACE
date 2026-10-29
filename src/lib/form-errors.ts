import axios from 'axios'

type ApiErrorResponse = {
  error?: {
    code?: string
    message?: string
  }
}

export function getApiErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    return error.response?.data.error?.message ?? fallback
  }
  return fallback
}

export function getApiErrorCode(error: unknown) {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    return error.response?.data.error?.code
  }
  return undefined
}
