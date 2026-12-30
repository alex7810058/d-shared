import {z} from 'zod'

import {etalonApi, parseEtalonNodeId, type EtalonCard} from '@/entities/etalon'
import {ApiResponseError, apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {standardPatch, type StandardProperties} from '../model/standard-properties'
import {findStandardsCatalog, parseCatalogRows} from '../utils/standards'

export class StandardNameConflict extends Error {}

/** Повторное создание запрещено, пока результат записи не подтверждён. */
export class UnconfirmedCreation extends Error {}

async function standardsCatalog() {
    const id = await diezApi.request(
        {iface: apiIfaces.catalog, method: apiMethods.getList},
        findStandardsCatalog,
    )
    return numericId(id)
}
function numericId(value: unknown): number {
    const id = Number(value)
    if (!Number.isSafeInteger(id) || id <= 0) throw Error('Некорректный идентификатор записи')
    return id
}

async function category(id: string): Promise<{catalogId: number; parentId: number}> {
    const parentId = numericId(id)
    const [catalogId, categories] = await Promise.all([
        standardsCatalog(),
        diezApi.request(
            {iface: apiIfaces.catalogCategory, method: apiMethods.getList},
            parseCatalogRows,
        ),
    ])
    if (
        !categories.some(
            (row) =>
                Number(row.id) === parentId &&
                Number(row.catalog_id) === catalogId &&
                !row.deleted_at,
        )
    )
        throw Error('Папка эталонов не найдена')
    return {catalogId, parentId}
}

async function save(card: EtalonCard, form: StandardProperties) {
    const {etalonId, revision} = card
    const properties = standardPatch(card, form)
    const changed = Object.keys(properties).length > 0
    let expectedRevision = revision
    if (changed) {
        try {
            const saved = await etalonApi.save({etalonId, expectedRevision: revision, properties})
            expectedRevision = saved.revision
        } catch (error) {
            if (error instanceof Error && error.message.includes('ETALON_REVISION_CONFLICT'))
                throw Error('Эталон изменился. Перечитайте сохранённые свойства.', {cause: error})
            if (error instanceof ApiResponseError) throw error
            // При потере ответа подтверждаем только одну ожидаемую запись.
            expectedRevision = revision + 1
        }
    }
    const current = await etalonApi.get(etalonId)
    if (current.revision !== expectedRevision || Object.keys(standardPatch(current, form)).length)
        throw Error('Не удалось подтвердить сохранение свойств эталона.')
    return current
}

/** Категории хранят только папки. Все операции с записями выполняет R13. */
export const standardActions = {
    async get(nodeId: string) {
        return etalonApi.get(parseEtalonNodeId(nodeId))
    },
    save,
    async create(parent: string | null, form: StandardProperties) {
        const parentCategoryId = parent === null ? null : numericId(parent)
        const templateName = form.name
        const properties = standardPatch(null, form)
        let created: EtalonCard | undefined
        try {
            created = await etalonApi.create({
                templateName,
                parentCategoryId,
                ...(Object.keys(properties).length > 0 && {properties}),
            })
            const current = await etalonApi.get(created.etalonId)
            if (
                current.revision !== created.revision ||
                current.parentCategoryId !== parentCategoryId ||
                current.name !== templateName ||
                current.snapshot.properties.templateName !== templateName ||
                Object.keys(standardPatch(current, form)).length
            )
                throw Error('Прочитанные свойства эталона отличаются от заданных.')
            return current
        } catch (error) {
            // Отказ при повторном чтении не означает отказа в создании.
            if (!created && error instanceof ApiResponseError) {
                if (/^ETALON_R15_DUPLICATE_TEMPLATE_NAME\b/.test(error.message))
                    throw new StandardNameConflict(
                        'Эталон с таким названием уже существует. Введите другое название.',
                        {cause: error},
                    )
                if (/^ETALON_PARENT_CATEGORY_NOT_FOUND\b/.test(error.message))
                    throw Error('Папка эталонов не найдена', {cause: error})
                throw error
            }
            throw new UnconfirmedCreation(
                'Не удалось подтвердить создание. Проверьте дерево эталонов.',
                {cause: error},
            )
        }
    },
    async remove(nodeId: string, expectedRevision: number | undefined) {
        if (!expectedRevision) throw Error('Не удалось определить ревизию эталона.')
        await etalonApi.archive({etalonId: parseEtalonNodeId(nodeId), expectedRevision})
    },
    async removeCategory(id: string) {
        const {parentId} = await category(id)
        const result = await diezApi.request(
            {
                iface: apiIfaces.catalogCategory,
                method: apiMethods.update,
                data: {id: parentId, deleted_at: new Date().toISOString()},
            },
            (value) => z.looseObject({id: z.number(), deleted_at: z.string()}).parse(value),
        )
        if (result.id !== parentId) throw Error('Удаление папки не подтверждено')
    },
    async createCategory(parent: string | null, name: string) {
        const cleanName = name.trim()
        if (!cleanName) throw Error('Введите название папки')
        const catalogId =
            parent === null ? await standardsCatalog() : (await category(parent)).catalogId
        return diezApi.request(
            {
                iface: apiIfaces.catalogCategory,
                method: apiMethods.create,
                data: {
                    catalog_id: catalogId,
                    parent_id: parent === null ? null : numericId(parent),
                    name: cleanName,
                },
            },
            (value) => z.looseObject({id: z.number().int().positive()}).parse(value),
        )
    },
}
