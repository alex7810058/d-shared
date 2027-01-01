import {referenceDefectError} from '@/entities/catalog'

import {nestedItems} from '../utils/nested-elements'
import {textValue} from '../utils/utils'

export const reusedFulcrumNumber =
    'Новая опора получила номер удаляемой опоры. В базе осталась прежняя конфигурация. Укажите свободный номер и сохраните ещё раз.'

/** Уточняет причину отказа по блоку, рабочему дефекту или подшипнику из отправленной конфигурации. */
export function assignmentRefusal(
    error: Error,
    draft: Record<string, unknown>,
    mode: 'edit' | 'create' | 'copy' = 'edit',
) {
    if (error.message.includes('BLOCK_FIELD_CONFLICT'))
        return 'Для одного параметра блока сохранены разные значения. Проверьте общие параметры блока. Изменения не записаны.'
    if (error.message.includes('DIAG_DEFECT_')) return referenceDefectError(error)
    const match = /\b(ASSIGNMENT_\w+|P2[CF]_\w+|BEARING_FULCRUM_\w+)(?::\s*(\S+))?/.exec(
        error.message,
    )
    if (!match) return
    const [, code = '', id] = match
    const bearing = code.startsWith('BEARING_')
    const item = nestedItems(bearing ? draft.bearings : draft.possible_defects).find(
        (row) => row.id === id,
    )
    const name = textValue(item?.name)
    const label = name ? ` «${name}»` : ''
    if (bearing)
        return code === 'BEARING_FULCRUM_CONFLICT'
            ? `У подшипника${label} указаны разные опоры.`
            : `Не удалось определить опору подшипника${label}.`
    switch (code) {
        case 'ASSIGNMENT_FULCRUM_COUNT': {
            const counts = /expected=(\d+) actual=(\d+)/.exec(error.message)
            return counts
                ? `Для дефекта${label} требуется опор — ${counts[1]}, выбрано — ${counts[2]}.`
                : `Проверьте количество опор дефекта${label}.`
        }
        case 'P2C_DS_DUPLICATE_FULCRUM':
            return 'В одном из дефектов одна опора указана дважды.'
        case 'P2C_DS_FULCRUM_OWNER_INVALID':
        case 'P2C_DS_FULCRUM_BLOCK_CONFLICT':
        case 'P2C_DS_BLOCK_NOT_FOUND':
            return 'Не удалось определить блок или опору назначенного дефекта.'
        case 'P2C_DS_PARAMETER_INVALID':
        case 'P2C_DS_PARAMETERS_TOO_MANY':
            return 'Сервер отклонил параметры назначенного дефекта.'
        case 'ASSIGNMENT_ENABLED_INVALID':
        case 'P2C_DS_ENABLED_INVALID':
            return 'Проверьте признак активности дефекта' + label + '.'
        case 'ASSIGNMENT_READBACK_MISMATCH':
            return 'При проверке записи назначения не совпали с отправленными. Сервер отменил изменения.'
        case 'ASSIGNMENT_DUPLICATE_ID':
        case 'ASSIGNMENT_WORKING_DUPLICATE_ID':
        case 'ASSIGNMENT_ID_COLLISION':
            return 'В агрегате повторяется идентификатор дефекта.'
        case 'ASSIGNMENT_LINK_INVALID':
            return `Проверьте блок и опоры дефекта${label}.`
        case 'ASSIGNMENT_BLOCK_REMOVED':
            return 'В удалённом блоке остались назначенные дефекты.'
        case 'ASSIGNMENT_GRAPH_STALE':
            return `Для дефекта${label} сохранена другая версия справочника правил. Изменения не записаны.`
        case 'ASSIGNMENT_RULE_UNVERIFIED':
        case 'ASSIGNMENT_PROCESSOR_CONFLICT':
            return `Не удалось подтвердить правило дефекта${label}.`
        case 'ASSIGNMENT_TARGET_INVALID':
            return `Проверьте номер элемента для дефекта${label}. Допустимы целые числа от 1 до 65535.`
        case 'ASSIGNMENT_IDENTITY_CONFLICT':
        case 'ASSIGNMENT_DIVERGED':
            if (mode === 'copy')
                return `Сервер не подтвердил назначение дефекта${label} для копии агрегата.`
            if (mode === 'create')
                return `Сервер не подтвердил назначение дефекта${label} при создании агрегата.`
            return new AggregateConflictError(
                `Назначение дефекта${label} расходится с данными сервера.`,
                {cause: error},
            )
        default:
            return `Сервер отклонил сохранение назначений. Проверьте дефекты агрегата.`
    }
}

/** Требует перечитать сохранённое состояние перед новой попыткой записи. */
export class AggregateReloadRequiredError extends Error {}

/** Отмена после конфликта должна вернуть оператору актуальную версию агрегата. */
export class AggregateConflictError extends AggregateReloadRequiredError {
    constructor(message: string, options?: ErrorOptions) {
        super(
            `${message} Нажмите «Отмена», чтобы сбросить правки и загрузить данные с сервера.`,
            options,
        )
    }
}

/** Распознаёт ответ API об отсутствующем или недействительном токене. */
export function isAggregateSessionError(error: unknown): boolean {
    const failure = error instanceof AggregateReloadRequiredError ? error.cause : error
    return (
        failure instanceof Error &&
        [
            'Неверный или просроченный токен',
            'Требуется токен авторизации',
            'Токен не привязан к текущему клиенту',
        ].includes(failure.message)
    )
}
