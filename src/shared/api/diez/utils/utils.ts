import {apiIfaces} from '../../api-ifaces'
import {apiMethods} from '../../api-methods'
import type {ApiRegistrationConfirmation} from '../model/types'

/** Отказ, явно полученный в ответе API. */
export class ApiResponseError extends Error {}

/** Проверяет прикладной ответ и извлекает данные либо ошибку сервера. */
export function parseApiResponse(response: unknown): unknown {
    if (
        !response ||
        typeof response !== 'object' ||
        !('Success' in response) ||
        typeof response.Success !== 'boolean'
    ) {
        throw new Error('Некорректный ответ API')
    }
    if (!response.Success) {
        const message =
            'Message' in response && typeof response.Message === 'string'
                ? response.Message
                : 'API отклонил запрос'
        throw new ApiResponseError(message)
    }
    return 'Data' in response ? response.Data : undefined
}
/** Проверяет служебное подтверждение регистрации приложения в API. */
export function isApiRegistrationConfirmation(data: unknown): data is ApiRegistrationConfirmation {
    return (
        !!data &&
        typeof data === 'object' &&
        'iface' in data &&
        'method' in data &&
        data.iface === apiIfaces.sys &&
        data.method === apiMethods.setApiServer
    )
}
