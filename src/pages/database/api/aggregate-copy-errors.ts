import {routePositionRefusals} from '../model/etalon-update-routes'
import {assignmentRefusal} from './save-errors'

/** Подсказывает, как избежать второй копии, если ответ сервера не получен. */
export function unconfirmedCreationMessage(identifier?: string) {
    const target = identifier ? `агрегат с идентификатором «${identifier}»` : 'новый агрегат'
    return `Не удалось подтвердить создание агрегата. Проверьте перед повтором, появился ли в рабочей базе ${target}. Если его нет, повторите операцию.`
}

export class AggregateCopySourceError extends Error {}
export class AggregateNameError extends Error {}

/** Распознаёт явный отказ при создании агрегата из эталона или рабочей копии. */
export function copyCreationRefusal(error: Error) {
    if (error.message.includes('AGGREGATE_COPY_NAME_DUPLICATE'))
        return new AggregateNameError('Такое название уже используется в выбранном размещении', {
            cause: error,
        })
    if (error.message.startsWith('ETALON_NAME_INVALID'))
        return new AggregateNameError('Укажите название копии длиной до 300 символов.', {
            cause: error,
        })
    for (const [code, reason] of Object.entries(routePositionRefusals))
        if (error.message.includes(code))
            return Error(`${reason} Копирование остановлено.`, {cause: error})
    if (error.message.includes('AGGREGATE_COPY_ROUTE_FAILED'))
        return Error('Не удалось перенести функции маршрутов. Агрегат не создан.', {cause: error})
}

/** Отличает явный отказ в копировании от потери ответа на запрос записи. */
export function aggregateCopyRefusal(error: Error, configuration: Record<string, unknown> = {}) {
    const {message} = error
    const creationError = copyCreationRefusal(error)
    if (creationError) return creationError
    if (message.includes('AGGREGATE_COPY_STALE'))
        return new AggregateCopySourceError(
            'Исходный агрегат или справочник правил изменился. Скопируйте агрегат заново.',
            {cause: error},
        )
    if (message.includes('AGGREGATE_COPY_VERSION_INVALID'))
        return new AggregateCopySourceError(
            'Сервер не распознал версию снимка. Скопируйте агрегат заново.',
            {cause: error},
        )
    if (message.includes('AGGREGATE_COPY_SOURCE_NOT_FOUND'))
        return new AggregateCopySourceError('Исходный агрегат не найден.', {cause: error})
    if (message.includes('ASSIGNMENT_DIVERGED'))
        return new AggregateCopySourceError(
            'Карточка дефекта расходится с рабочим диагностическим состоянием исходного агрегата. Копирование остановлено.',
            {cause: error},
        )
    if (/baseCRUD.*is not a function|method not found|метод .*не найден/i.test(message))
        return new AggregateCopySourceError(
            'Сервер не поддерживает копирование агрегата с сохранением рабочих диагностических состояний.',
            {cause: error},
        )
    if (message.includes('COPY_TARGET_NOT_FOUND'))
        return Error('Место вставки изменилось. Выберите его заново.', {cause: error})
    if (message.includes('AGGREGATE_COPY_PLACEMENT_NOT_FOUND'))
        return Error('Выбранное размещение не найдено.', {cause: error})
    if (message.includes('AGGREGATE_UNITID_DUPLICATE'))
        return Error('Этот идентификатор агрегата уже используется', {cause: error})
    const refusal = assignmentRefusal(error, configuration, 'copy')
    return typeof refusal === 'string' ? Error(refusal, {cause: error}) : refusal
}
