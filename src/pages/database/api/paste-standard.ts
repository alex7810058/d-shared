import {etalonApi} from '@/entities/etalon'
import {ApiResponseError} from '@/shared/api'

import {sameConfiguration} from '../utils/configuration'
import type {AggregateCopySource} from './aggregate-copy-api'
import {aggregateCopyRefusal} from './aggregate-copy-errors'
import {StaleStandardError} from './create-from-standard'

export type CopySource = AggregateCopySource | {etalonId: number; revision: number}

export class StandardCopyUnconfirmedError extends Error {
    constructor(cause: unknown) {
        super('Не удалось подтвердить создание эталона. Проверьте каталог перед повтором.', {cause})
    }
}

/** Создаёт эталон из версии в буфере и перечитывает его из целевого каталога. */
export async function pasteStandard(
    source: CopySource,
    parentCategoryId: number | null,
    afterEtalonId: number | null,
    isCurrent = () => true,
    missingTemplateName?: string,
) {
    const from =
        'etalonId' in source
            ? {etalonId: source.etalonId, expectedRevision: source.revision}
            : {
                  sourceUnitId: source.sourceId,
                  ...(missingTemplateName ? {missingTemplateName} : {}),
                  snapshotSha256: source.snapshotSha256,
                  graphSha256: source.graphSha256,
              }
    const created = await etalonApi
        .copy({...from, parentCategoryId, afterEtalonId, autoIdentity: true}, isCurrent)
        .catch((error: unknown) => {
            if (error instanceof ApiResponseError) {
                if (
                    /ETALON_R15_DUPLICATE_TEMPLATE_NAME|ETALON_UPDATE_SOURCE_CHANGED/.test(
                        error.message,
                    )
                )
                    throw Error(
                        'Эталон уже существует или имя связи изменилось. Перечитайте свойства.',
                    )
                if (/ETALON_(REVISION_CONFLICT|NOT_FOUND|ARCHIVED)/.test(error.message))
                    throw new StaleStandardError()
                if (
                    /AGGREGATE_COPY_ROUTE_FAILED|ETALON_ROUTE_COPY_READBACK_MISMATCH/.test(
                        error.message,
                    )
                )
                    throw Error('Не удалось перенести функции маршрутов. Эталон не создан.', {
                        cause: error,
                    })
                if (error.message.includes('ETALON_UNIT_NOT_FOUND'))
                    throw Error('Исходный агрегат не найден.', {cause: error})
                if (error.message.includes('ETALON_PARENT_CATEGORY_NOT_FOUND'))
                    throw Error('Папка эталонов недоступна. Выберите другую папку.')
                if (error.message.includes('ETALON_COPY_ORDER_MIGRATION_REQUIRED'))
                    throw Error('Сервер ещё не поддерживает выбор места вставки эталона.')
                const refusal = aggregateCopyRefusal(error)
                if (refusal) throw refusal
            }
            throw new StandardCopyUnconfirmedError(error)
        })
    if (!isCurrent()) throw Error('Сессия завершена.')
    try {
        const saved = await etalonApi.get(created.etalonId)
        if (
            (missingTemplateName &&
                saved.snapshot.properties.templateName !== missingTemplateName) ||
            !sameConfiguration(saved, {...created, databaseWritePerformed: false})
        )
            throw Error('Прочитана другая версия эталона.')
        return {id: saved.etalonId, revision: saved.revision}
    } catch (error) {
        throw new StandardCopyUnconfirmedError(error)
    }
}
