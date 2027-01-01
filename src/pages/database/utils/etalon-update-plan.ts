import {z} from 'zod'

import {bearingFulcrumId} from '@/entities/aggregate'
import {apiIfaces, apiMethods} from '@/shared/api'

import type {
    Etalon,
    EtalonConfiguration,
    EtalonPictureRead,
    EtalonUpdateDirection,
    EtalonUpdateRead,
    EtalonUpdateResponse,
} from '../model/etalon-update'
import {routePositionRefusals} from '../model/etalon-update-routes'

const legacyIdentity = z.looseObject({templateName: z.unknown().optional()})
const confirmedIdentity = z.object({
    contractVersion: z.literal(1),
    source: z.literal('explicit-operator-confirmed'),
    templateName: z.string().trim().min(1),
})

/** Читает текст поля «Эталон» отдельно от названия карточки и ключа R13. */
export function getEtalonTemplateName(etalon: Etalon) {
    if (etalon.snapshot.properties.templateName !== undefined)
        return etalon.snapshot.properties.templateName
    const identity = legacyIdentity.safeParse(etalon.snapshot.diesLegacyTemplateIdentityV1)
    const name = identity.data?.templateName
    return name === null || typeof name === 'string' ? name : undefined
}

/** Для группового обмена имя связи должно быть явно подтверждено в каталоге. */
export function readConfirmedEtalonLink(etalon: Etalon) {
    return confirmedIdentity.safeParse(etalon.snapshot.diesLegacyTemplateIdentityV1).data
        ?.templateName
}

/** Сервер сам собирает ДС и рисунки из полей редактора. Для конфигурации проверяем имя. */
export function checkEtalonMaterial(etalon: Etalon, mask: number) {
    const name = getEtalonTemplateName(etalon)
    if (mask & 4 && !name) throw Error('Не указано имя в поле «Эталон» для переноса конфигурации.')
    return name
}

type Row = EtalonConfiguration['blocks'][number]
const live = (rows: Row[]) => rows.filter((row) => row.id !== '__fp__')
const blockCountWarning = 'Число блоков различается. Выберите эталон с таким же числом блоков.'

/** Определяет отказ R15I из-за разного числа блоков. */
export function isEtalonBlockCountConflict(message: string) {
    return /^R15F(?:G)?_CUNIT_BLOCK_DECISION_REQUIRED$/.test(message)
}

/** Определяет конфликты, при которых серверу требуется свежий предпросмотр. */
export function isEtalonPlanConflict(message: string) {
    return /^R15(?:I|F|FG|H)_(?:PREVIEW_STALE|ETALON_REVISION_CONFLICT|ETALON_REVISION_CHANGED)$|^could not serialize access/.test(
        message,
    )
}

const applyPermissionDenied = `Доступ запрещён: ${apiIfaces.unit}.${apiMethods.applyIntegratedEtalonUpdateR15I}`
const confirmedRefusals: Record<string, string> = {
    ...routePositionRefusals,
    R15I_COMPONENT_FINGERPRINT_DRIFT:
        'Результат отличается от предпросмотра. Сервер отменил все изменения.',
    R15I_ETALON_TEMPLATE_IDENTITY_CHANGED: 'Изменилось поле «Эталон». Сервер отменил обновление.',
    R15H_WORKING_SLOTS_READBACK_FAILED:
        'Не удалось сохранить позиции маршрутов. Сервер отменил обновление.',
    R15H_ROUTE_READBACK_FAILED:
        'Не удалось проверить функции и привязки маршрута. Сервер отменил обновление.',
    R15H_ARCHIVE_READBACK_FAILED:
        'Не удалось проверить архив маршрутов. Сервер отменил обновление.',
    R15H_MULTIPLE_MAIN_ROUTES:
        'Допускается только один основной маршрут. Проверьте выбранные позиции.',
    R15H_FULCRUM_NUMBER_UNVERIFIED:
        'Не удалось однозначно определить номера опор для переноса функций маршрута.',
    R15H_SOURCE_FULCRUM_UNRESOLVED: 'В исходном маршруте есть ссылка на неизвестную опору.',
    R15H_SOURCE_FULCRUM_CONFLICT:
        'В функции маршрута номер точки измерения расходится с номером опоры.',
    R15H_TARGET_FULCRUM_UNRESOLVED:
        'В итоговой конфигурации не найдена опора для функции маршрута.',
    R15H_UNASSIGNED_ROUTE_COLLISION:
        'Этот маршрут уже сохранён в эталоне вне трёх позиций. Выберите другой маршрут.',
}
const compositionChanged = new Set([
    'R15F_NESTED_DECISION_REQUIRED',
    'R15FG_NESTED_DECISION_REQUIRED',
    'R15F_SUPPLEMENT_DECISION_REQUIRED',
    'R15FG_SUPPLEMENT_DECISION_REQUIRED',
    'R15F_BEARING_DECISION_REQUIRED',
    'R15F_UNUSED_NESTED_DECISION',
    'R15F_EQUAL_NESTED_COUNT_CHANGED',
])
const routeSlotsChanged = new Set([
    'R15H_ROUTE_ARCHIVE_MISSING',
    'R15H_ROUTE_SLOT_ARCHIVE_SHA_UNPROVEN',
    'R15H_SOURCE_SLOT_NOT_CONFIGURED',
    'R15H_BOUND_ARCHIVED_ROUTE_NOT_FOUND',
    'R15H_OBJECT_REQUIRED:operator slot binding',
])
const placementChanged = new Set([
    'R15I_UNIT_PLACEMENT_NOT_PROVEN',
    'R15I_PLACEMENT_NOT_FOUND',
    'R15I_ARCHIVED_PLACEMENT_IN_CHAIN',
    'R15I_PLACEMENT_PARENT_MISSING',
    'R15I_PLACEMENT_PARENT_CYCLE',
])
const preApplyRefusals = new Set([
    ...compositionChanged,
    ...routeSlotsChanged,
    ...placementChanged,
    'R15I_SELECTION_STALE',
    'R15I_GROUP_SESSION_REQUIRED',
    'R15I_UNUSED_TARGET_OPTIONS',
    'R15I_NO_MATCHED_UNITS',
    'R15I_SELECTED_UNIT_MISSING',
    'R15I_PLACEMENT_LEVEL_BINDING_NOT_IN_DATABASE',
    'R15I_SCOPE_PLACEMENT_NOT_FOUND',
    'R15I_SCOPE_PLACEMENT_LEVEL_MISMATCH',
    'R15I_TEMPLATE_NOT_MATERIALIZED',
    'R15F_SOURCE_UNIT_PROPERTIES_NOT_MATERIALIZED',
    'R15F_CFG_FOUR_SET_SOURCE_DS_NOT_MATERIALIZED',
    'R15F_SOURCE_DS_NOT_MATERIALIZED',
    'R15FG_SOURCE_DS_NOT_MATERIALIZED',
    'R15FG_SOURCE_PICTURES_NOT_MATERIALIZED',
    'R15F_UNVERIFIED_FULCRUM_BINDING',
    'R15F_CROSS_BLOCK_REFERENCE_NOT_MAPPED',
    ...Object.keys(confirmedRefusals),
    'R15I_ETALON_NOT_FOUND',
    'R15I_TARGET_UNIT_NOT_FOUND',
    'R15I_SOURCE_UNIT_NOT_FOUND',
    'R15I_REVERSE_UPDATE_FORBIDDEN',
    'R15I_REVERSE_MASTER_SHAFT_UNRESOLVED',
    'Требуется токен авторизации',
    'Неверный или просроченный токен',
    'Токен не привязан к текущему клиенту',
    applyPermissionDenied,
])

/** Отличает подтверждённый отказ или откат от потери ответа на операцию. */
export function isEtalonPreApplyRefusal(message: string) {
    return (
        isEtalonBlockCountConflict(message) ||
        preApplyRefusals.has(message.split(':', 1)[0]!) ||
        preApplyRefusals.has(message) ||
        /^R15H_(?:TARGET_DEVICE_BINDING|DEVICE_BINDING_RECONCILIATION|SOURCE_ROUTE_HEADER_UNKNOWN|EMPTY_SOURCE_CLEAR|UNASSIGNED_ROUTE_ID_CONFLICT|WORKING_DEVICE_SNAPSHOT|SOURCE_DEVICE_SNAPSHOT|DEVICE_BINDING_NOT_TRANSFERABLE|TARGET_ROUTE_NOT_FOUND|SOURCE_WORKING_ROUTE_NOT_FOUND|DESTINATION_ROUTE_STALE|DESTINATION_ROUTE_TYPE_MISMATCH)/.test(
            message,
        )
    )
}

/** Показывает отличие числа блоков до попытки обновления. */
export function checkEtalonBlockCount(etalon: EtalonConfiguration, unit: EtalonConfiguration) {
    const from = live(etalon.blocks).length
    const into = live(unit.blocks).length
    if (from !== into)
        throw Error(`${blockCountWarning} Блоков в эталоне: ${from}, в агрегате: ${into}.`)
    return from
}

function blockOwner(
    config: EtalonConfiguration,
    row: Row,
    kind: 'shafts' | 'fulcrums' | 'transmissions',
) {
    if (kind === 'shafts') return row.block
    if (kind === 'transmissions') return row.blockId ?? row.block
    if (!row.shaft) return row.block
    return live(config.shafts).find((shaft) => shaft.id === row.shaft)?.block
}

function rowsInBlock(
    config: EtalonConfiguration,
    blockId: string,
    kind: 'shafts' | 'fulcrums' | 'transmissions',
) {
    return live(config[kind]).filter((row) => blockOwner(config, row, kind) === blockId)
}

export type EtalonDifference = {
    key: string
    title: string
    counts: string[]
    canReplace: boolean
}

const blockCollectionLabels = {
    shafts: 'Валы',
    fulcrums: 'Опоры',
    transmissions: 'Передачи',
} as const
const blockCollections = ['shafts', 'fulcrums', 'transmissions'] as const
const rowIdentity = (row: Row) =>
    typeof row.number === 'number' ? `№ ${row.number} (${row.id})` : row.id

/** Расшифровывает только различие, которое запросил сервер и подтвердили оба снимка. */
export function getEtalonDifference(
    error: string,
    source: EtalonConfiguration,
    target: EtalonConfiguration,
    mask: number,
    direction: EtalonUpdateDirection,
): EtalonDifference | undefined {
    const describeCount = (label: string, from: number, to: number) =>
        direction === 'unit-to-etalon'
            ? `${label} — в агрегате ${from}, в эталоне ${to}`
            : `${label} — в эталоне ${from}, в агрегате ${to}`
    const nested = /^(?:R15F|R15FG)_NESTED_DECISION_REQUIRED:(blocks\[(\d+)\])$/.exec(error)
    const cfgChild = /^R15F_(SUPPLEMENT|BEARING)_DECISION_REQUIRED:(.+)$/.exec(error)
    const pictureShaft = /^R15FG_SUPPLEMENT_DECISION_REQUIRED:supplements:(.+)$/.exec(error)
    const childId = cfgChild?.[2] ?? pictureShaft?.[1]
    if (!nested && !childId) return undefined
    const unavailable = Error(
        'Не удалось подтвердить, к каким элементам относится решение сервера. Обновите предпросмотр.',
    )
    if (
        [source, target].some((config) =>
            Object.values(config).some(
                (rows) => new Set(rows.map((row) => row.id)).size !== rows.length,
            ),
        )
    )
        throw unavailable
    const targetBlocks = live(target.blocks)
    const childKind = cfgChild?.[1] === 'BEARING' ? 'fulcrums' : 'shafts'
    const targetChild = childId && live(target[childKind]).find((item) => item.id === childId)
    const position = nested
        ? Number(nested[2])
        : targetBlocks.findIndex(
              (block) => targetChild && block.id === blockOwner(target, targetChild, childKind),
          )
    const left = live(source.blocks)[position]
    const right = targetBlocks[position]
    if (!left || !right) throw unavailable
    const sourceBlock = typeof left.name === 'string' && left.name.trim() ? left.name : left.id
    const targetBlock = typeof right.name === 'string' && right.name.trim() ? right.name : right.id
    const title = `Блок ${position + 1} — ${sourceBlock} → ${targetBlock}`
    const canReplace = Boolean(mask & 4)
    if (nested) {
        const counts = blockCollections.flatMap((kind) => {
            const from = rowsInBlock(source, left.id, kind).length
            const into = rowsInBlock(target, right.id, kind).length
            return from === into ? [] : [describeCount(blockCollectionLabels[kind], from, into)]
        })
        if (!counts.length) throw unavailable
        return {key: nested[1]!, title, counts, canReplace}
    }
    if (!targetChild) throw unavailable
    const a = rowsInBlock(source, left.id, childKind)
    const b = rowsInBlock(target, right.id, childKind)
    const childPosition = b.findIndex((item) => item.id === targetChild.id)
    const sourceChild = a[childPosition]
    if (!sourceChild || a.length !== b.length) throw unavailable
    const collection = childKind === 'fulcrums' ? 'bearings' : 'supplements'
    const owner = (row: Row) =>
        collection === 'bearings' ? bearingFulcrumId(row) : (row.shaftId ?? row.shaft)
    const label = collection === 'bearings' ? 'Подшипники опоры' : 'Довески вала'
    const childLabel = collection === 'bearings' ? 'Опора' : 'Вал'
    const from = live(source[collection]).filter((row) => owner(row) === sourceChild.id).length
    const into = live(target[collection]).filter((row) => owner(row) === targetChild.id).length
    if (from === into) throw unavailable
    return {
        key: `${collection}:${targetChild.id}`,
        title: `${title}. ${childLabel} ${rowIdentity(sourceChild)} → ${rowIdentity(targetChild)}`,
        counts: [describeCount(label, from, into)],
        canReplace,
    }
}

/** Переводит известные причины остановки API в подсказки оператору. */
export function etalonUpdateError(error: unknown, direction: EtalonUpdateDirection): string {
    const message = error instanceof Error ? error.message : ''
    const reverse = direction === 'unit-to-etalon'
    const code = message.split(':', 1)[0]!
    if (Object.hasOwn(confirmedRefusals, code)) return confirmedRefusals[code]!
    if (
        /^R15H_(?:TARGET_ROUTE_NOT_FOUND|SOURCE_WORKING_ROUTE_NOT_FOUND|DESTINATION_ROUTE_STALE|DESTINATION_ROUTE_TYPE_MISMATCH)/.test(
            message,
        )
    )
        return 'Маршруты изменились. Перечитайте позиции и проверьте соответствие.'
    if (isEtalonBlockCountConflict(message)) return blockCountWarning
    if (placementChanged.has(message))
        return 'Не удалось подтвердить размещение агрегатов. Перечитайте получателей.'
    if (compositionChanged.has(code))
        return 'Состав изменился. Постройте новый предпросмотр и проверьте выбор.'
    if (isEtalonPlanConflict(message))
        return 'Предпросмотр устарел. Проверьте новый план перед подтверждением.'
    if (message === 'R15FG_SOURCE_PICTURES_NOT_MATERIALIZED' && reverse)
        return 'Рисунки недоступны: в рабочем агрегате нет материала для обмена.'
    if (/^R15FG_SOURCE_PICTURES_NOT_MATERIALIZED$|^IDOK_P2[CE]_/.test(message))
        return 'Рисунки недоступны: сервер не смог прочитать схемы эталона.'
    if (/^R15F(?:G)?_(?:CFG_FOUR_SET_)?SOURCE_DS_NOT_MATERIALIZED$/.test(message))
        return 'Диагностические состояния недоступны: серверу нужны данные ДС для выбранной замены.'
    if (/^R15F_(?:UNVERIFIED_FULCRUM_BINDING|CROSS_BLOCK_REFERENCE_NOT_MAPPED)/.test(message))
        return 'Сервер не смог установить соответствие связанных элементов. Перенос остановлен.'
    if (/^R15I_TARGET_UNIT_NOT_FOUND$/.test(message))
        return 'Агрегат больше недоступен для обновления.'
    if (message === 'R15I_SOURCE_UNIT_NOT_FOUND') return 'Исходный агрегат больше недоступен.'
    if (/^R15H_(?:TARGET_DEVICE_BINDING|DEVICE_BINDING_RECONCILIATION)/.test(message))
        return 'Выбранный рабочий маршрут связан с прибором. Выберите отдельную копию или другую цель.'
    if (message.startsWith('R15H_SOURCE_ROUTE_HEADER_UNKNOWN:'))
        return 'В архиве эталона нет настроек заголовка для замены выбранного рабочего маршрута.'
    if (message.startsWith('R15H_UNASSIGNED_ROUTE_ID_CONFLICT:'))
        return 'Этот маршрут уже сохранён в эталоне вне трёх позиций. Выберите другой маршрут.'
    if (routeSlotsChanged.has(message) || routeSlotsChanged.has(code))
        return 'Сохранённые позиции маршрутов эталона отсутствуют или устарели.'
    if (
        /^R15H_(?:WORKING_DEVICE_SNAPSHOT|SOURCE_DEVICE_SNAPSHOT|DEVICE_BINDING_NOT_TRANSFERABLE)/.test(
            message,
        )
    )
        return 'Выбранный источник содержит сведения о физической привязке. Сервер остановил перенос.'
    if (message === 'R15F_SOURCE_UNIT_PROPERTIES_NOT_MATERIALIZED')
        return 'Для переноса конфигурации нужны сохранённые свойства рабочего агрегата.'
    if (message === 'R15I_REVERSE_MASTER_SHAFT_UNRESOLVED')
        return 'Задающего вала нет в итоговой конфигурации эталона. Проверьте выбранные решения.'
    if (message === 'R15I_OBJECT_REQUIRED:etalon.templateIdentity')
        return 'Снимок R13 не содержит данных о связи эталона для обмена.'
    if (/^ETALON_NOT_FOUND|^R15I_ETALON_NOT_FOUND$/.test(message))
        return 'Эталон больше недоступен в каталоге R13.'
    if (
        message === 'R15I_REVERSE_UPDATE_FORBIDDEN' ||
        (reverse && message === applyPermissionDenied)
    )
        return 'Нет доступа для обновления эталона из агрегата.'
    if (message === applyPermissionDenied) return 'Нет доступа для обновления агрегата из эталона.'
    if (error instanceof Error && !/^[A-Z\d_]+[: ]/.test(message) && /[А-Яа-яЁё]/.test(message))
        return message
    return 'Не удалось получить подтверждённый план обновления. Проверьте выбранный эталон и категории.'
}

/** Сверяет итоговые данные с планом с учётом привязок рисунков после переноса конфигурации. */
export function checkEtalonReadback(
    response: EtalonUpdateResponse,
    configuration: EtalonUpdateRead,
    pictures?: EtalonPictureRead,
) {
    const cfg = response.preliminary.find((stage) => stage.stage === 'CfgDs')?.memberReports[0]
    const pic = response.preliminary.find((stage) => stage.stage === 'Picture')?.memberReports[0]
    const configurationHash = pic?.afterConfigSha256 ?? cfg?.afterConfigSha256
    return {
        matches:
            (configurationHash === undefined ||
                configurationHash === configuration.configurationSha256) &&
            (!cfg ||
                (cfg.afterDsSha256 === configuration.dsSha256 &&
                    cfg.afterTopMetaSha256 === configuration.topMetaSha256 &&
                    (!cfg.changedDs || configuration.diagnosticStatesInitialized))) &&
            (!pic ||
                (pic.afterPictureSha256 === pictures?.pictureSha256 &&
                    configuration.configurationSha256 === pictures.configurationSha256 &&
                    (!pic.changedPicture || pictures.picturesInitialized))),
    }
}
