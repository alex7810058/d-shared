import {AuthorizationError, NoRespondersError, TimeoutError} from '@nats-io/nats-core'

/** Преобразует ошибки NATS и вложенные причины в сообщение для пользователя. */
export function getNatsErrorMessage(error: unknown): string {
    if (error instanceof AuthorizationError) {
        return 'Для подключения войдите заново.'
    }
    if (error instanceof NoRespondersError) return 'Нет сервиса, отвечающего на этот subject.'
    if (error instanceof TimeoutError) return 'Время ожидания ответа истекло.'
    if (error instanceof Error && error.cause instanceof Error) {
        return getNatsErrorMessage(error.cause)
    }
    return error instanceof Error ? error.message : 'Не удалось выполнить запрос к NATS.'
}
