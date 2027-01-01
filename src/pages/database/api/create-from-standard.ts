import {z} from 'zod'

import {etalonApi, type EtalonSummary} from '@/entities/etalon'
import {displayMachineId} from '@/entities/machine-properties'
import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {copyCreationRefusal, unconfirmedCreationMessage} from './aggregate-copy-errors'
import {transferredAssignments} from './assignment-cards'
import {assignmentRefusal} from './save-errors'
import {standardTransfer, verifyStandardTransfer, type CreationOverrides} from './standard-transfer'

export class AggregateUnitIdError extends Error {}

export class StaleStandardError extends Error {
    constructor() {
        super('Эталон изменился. Выберите его заново.')
    }
}

export class CreatedAggregateUnconfirmedError extends Error {
    readonly aggregateId?: number
    constructor(aggregateId?: number, code?: string) {
        const identifier = code && displayMachineId(code)
        super(
            aggregateId && identifier
                ? `Агрегат «${identifier}» создан. Не удалось проверить свойства. Откройте агрегат в дереве и проверьте сохранённые значения.`
                : aggregateId
                  ? `Агрегат ${aggregateId} создан, но перенос не подтверждён. Проверьте его перед повтором.`
                  : unconfirmedCreationMessage(identifier),
        )
        this.aggregateId = aggregateId
    }
}

/** Сохраняет возможность исправить явный отказ в идентификаторе без повторной отправки. */
export function aggregateIdentityRefusal(error: ApiResponseError) {
    if (/^(AGGREGATE_UNITID_DUPLICATE|ETALON_UNITID_ALREADY_EXISTS)\b/.test(error.message))
        return new AggregateUnitIdError('Идентификатор уже занят.', {cause: error})
    if (/^AGGREGATE_UNITID_LEGACY_PLACEHOLDER\b/.test(error.message))
        return new AggregateUnitIdError('Для агрегата без идентификатора укажите «???».', {
            cause: error,
        })
    if (error.message === 'AGGREGATE_PROPERTY_INVALID: unitid')
        return new AggregateUnitIdError(
            'Укажите идентификатор длиной до 100 символов без пробелов.',
            {cause: error},
        )
}

function creationRefusal(error: ApiResponseError, configuration: Record<string, unknown>) {
    if (
        /COPY_TARGET_NOT_FOUND|DESTINATION_PLACEMENT_NOT_FOUND|COPY_PLACEMENT_NOT_FOUND/.test(
            error.message,
        )
    )
        return Error('Место вставки изменилось. Выберите его заново.', {cause: error})
    const conflict = aggregateIdentityRefusal(error)
    if (conflict) return conflict
    if (/ETALON_(REVISION_CONFLICT|NOT_FOUND|ARCHIVED)/.test(error.message))
        return new StaleStandardError()
    if (/неизвестный метод|метод.*не найден|unknown method|method.*not found/iu.test(error.message))
        return Error('Создание из эталона недоступно на сервере.')
    const refusal = copyCreationRefusal(error) ?? assignmentRefusal(error, configuration, 'create')
    if (refusal) return refusal instanceof Error ? refusal : Error(refusal, {cause: error})
}

function matchesCopyName(source: string, actual: string) {
    if (actual === source) return true
    const suffix = /_[1-9]\d*$/.exec(actual)?.[0]
    if (!suffix || !Number.isSafeInteger(Number(suffix.slice(1)))) return false
    const limit = 300 - suffix.length
    const prefix = (length: number) => source.slice(0, length).replace(/[\uD800-\uDBFF]$/u, '')
    let base = prefix(limit)
    if (source.includes('(В)') && !base.includes('(В)')) base = prefix(limit - 3) + '(В)'
    return actual === base + suffix
}

/** Создаёт машину одной операцией из выбранной ревизии R13 и отдельно проверяет результат. */
export async function createFromStandard(
    input: {
        name?: string
        unitid?: string
        placement_id: number
        afterUnitId?: number | null
        properties?: CreationOverrides
    },
    source: Pick<EtalonSummary, 'etalonId' | 'revision'>,
    isCurrent = () => true,
) {
    const {etalonId, revision: expectedRevision} = source
    const card = await etalonApi.get(etalonId).catch((error: unknown) => {
        if (error instanceof ApiResponseError && error.message.includes('ETALON_NOT_FOUND'))
            throw new StaleStandardError()
        throw Error('Не удалось прочитать эталон. Агрегат не создан.', {cause: error})
    })
    if (!isCurrent()) throw Error('Сессия завершена.')
    if (card.revision !== expectedRevision) throw new StaleStandardError()
    const machineName = card.snapshot.properties.name
    const name = input.name || (typeof machineName === 'string' && machineName.trim()) || card.name
    const expected = standardTransfer(card, name, input.properties)
    const data = {
        etalonId,
        expectedRevision,
        ...(input.properties && {properties: input.properties}),
        ...(!input.name || !input.unitid ? {autoIdentity: true} : {}),
        ...(input.name && {name: input.name}),
        ...(input.unitid && {unitid: input.unitid}),
        ...(input.afterUnitId !== undefined && {afterUnitId: input.afterUnitId}),
        placementId: input.placement_id,
    }
    let created: {
        createdUnitId: number
        unitid: string
        name: string
        assignmentVersionChanges?: unknown
    }
    try {
        created = await diezApi.request(
            {iface: apiIfaces.unit, method: apiMethods.createUnitFromEtalon, data},
            (value) =>
                z
                    .object({
                        contractVersion: z.literal(1),
                        createdUnitId: z.int().positive(),
                        etalonId: z.literal(etalonId),
                        name: input.name
                            ? z.literal(expected.name)
                            : z.string().refine((value) => matchesCopyName(expected.name, value)),
                        unitid: input.unitid ? z.literal(input.unitid) : z.string().min(1),
                        placementId: z.literal(data.placementId),
                        databaseWritePerformed: z.literal(true),
                        assignmentVersionChanges: z.unknown().optional(),
                    })
                    .parse(value),
            {isCurrent},
        )
    } catch (error) {
        if (error instanceof ApiResponseError) {
            const refusal = creationRefusal(error, expected.configuration)
            if (refusal) throw refusal
        }
        throw new CreatedAggregateUnconfirmedError(undefined, input.unitid)
    }
    if (!isCurrent()) throw Error('Сессия завершена.')
    const id = created.createdUnitId
    try {
        // Сначала сохраняем ID, чтобы при неверном подтверждении можно было найти машину.
        expected.configuration.possible_defects = transferredAssignments(
            expected.configuration.possible_defects,
            created.assignmentVersionChanges,
        )
        await verifyStandardTransfer(
            id,
            {...input, unitid: created.unitid},
            {...expected, name: created.name},
        )
    } catch {
        throw new CreatedAggregateUnconfirmedError(id)
    }
    return {id}
}
