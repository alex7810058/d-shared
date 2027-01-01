import {z} from 'zod'

import {parseSchema, positiveIdSchema} from '@/shared/lib/validation'

const marker = 'DIEZRE-MRS/1:'
const familyMarker = 'DIEZRE-MRS/'
const decoder = new TextDecoder('windows-1251')
const characters = new Map(
    Array.from(
        decoder.decode(Uint8Array.from({length: 256}, (_, index) => index)),
        (char, byte) => [char, byte],
    ),
)
const exactSchema = z.object({
    name: z.string(),
    routes: z
        .array(
            z.union([
                z.strictObject({
                    uid: positiveIdSchema,
                    measureRouteId: positiveIdSchema,
                    unitCode: z.string().min(1).optional(),
                }),
                z
                    .strictObject({
                        uid: positiveIdSchema,
                        kind: z.literal('contour'),
                        mode: z.literal([31, 32]),
                        pointNo: z.int().min(1).max(99),
                        unitCode: z.string().min(1).optional(),
                    })
                    .refine(({mode, pointNo}) => mode !== 32 || pointNo === 1),
            ]),
        )
        .min(1),
})
const payloadSchema = exactSchema.extend({
    legacyTypes: z.array(z.literal([0, 1, 2, 3])).optional(),
})

export type ExactMrs = z.infer<typeof exactSchema>
export type LegacyMrsRoute =
    | {unitCode: string; type: 0 | 1 | 2}
    | {unitCode: string; type: 3; mode: 31 | 32; pointNo: number}
export type RouteTaskMrs =
    | ({format: 'diezre'; legacyRoutes?: LegacyMrsRoute[]} & ExactMrs)
    | {format: 'legacy'; name: string; routes: LegacyMrsRoute[]}

function encodeLegacy(text: string) {
    return Uint8Array.from(Array.from(text, (char) => characters.get(char) ?? 0x3f))
}

function isLegacyText(text: string) {
    return (
        !text.includes(';') &&
        Array.from(text).every((char) => char.charCodeAt(0) >= 32 && characters.has(char))
    )
}

/** Записывает ручной формат Legacy и точные ссылки в хвосте, который Legacy не читает как состав. */
export function encodeRouteTaskMrs(task: ExactMrs, legacyRows?: string[]) {
    const validated = parseSchema(exactSchema, task)
    const compatible =
        legacyRows?.length === validated.routes.length &&
        isLegacyText(validated.name) &&
        legacyRows.every((row) => isLegacyText(row) && !row.includes(','))
    const prefix = compatible ? [validated.name, ...legacyRows].join(';') : 'Маршрут'
    const legacyTypes = compatible
        ? legacyRows.map((row) => parseLegacyRow(row, true).type)
        : undefined
    // Legacy обрабатывает точку с запятой после запятой как конец настройки.
    const extra = JSON.stringify({...validated, legacyTypes}).replace(
        /[^\x20-\x7e]|;/g,
        (char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'),
    )
    return {bytes: encodeLegacy(prefix + ';,' + marker + extra), legacyCompatible: compatible}
}

function parseLegacyRow(line: string, allowContours = false): LegacyMrsRoute {
    const row = line.replace(/^т:[^-]+-/, '')
    const separator = row.indexOf(' -')
    if (/<3(?:\s|>)/.test(row)) {
        if (!allowContours)
            throw new Error('Контурные диаграммы в файлах .mrs не поддерживаются для этого прибора')
        const contour = /<3 тип КД-(оп(\d{1,2}):13|осн:24)>#(\d{1,2})$/.exec(row)
        if (separator <= 0 || !contour)
            throw new Error('В файле есть неподдерживаемая строка контура')
        const pointNo = Number(contour[3])
        const mode = contour[2] ? 31 : 32
        if (
            pointNo < 1 ||
            pointNo > 99 ||
            (mode === 31 && Number(contour[2]) !== pointNo) ||
            (mode === 32 && pointNo !== 1)
        )
            throw new Error('В файле указан некорректный номер контура')
        return {unitCode: row.slice(0, separator), type: 3, mode, pointNo}
    }
    const match = /^(?:[^<]+)(?:<([012])(?: [^>]*)?>)?$/.exec(row)
    if (separator <= 0 || !match) throw new Error('В файле есть неподдерживаемая строка маршрута')
    const type = match[1] === '1' ? 1 : match[1] === '2' ? 2 : 0
    return {unitCode: row.slice(0, separator), type}
}

function parseLegacyRows(rows: string, allowContours: boolean) {
    if (!rows.endsWith(';')) throw new Error('Некорректный список маршрутов .mrs')
    return rows
        .slice(0, -1)
        .split(';')
        .map((row) => parseLegacyRow(row, allowContours))
}

/** Читает ручной состав Legacy или расширенный .mrs ДИЭС. */
export function decodeRouteTaskMrs(
    bytes: Uint8Array,
    {
        allowLegacySettings = true,
        allowContours = false,
    }: {allowLegacySettings?: boolean; allowContours?: boolean} = {},
): RouteTaskMrs {
    const source = decoder.decode(bytes)
    const boundary = source.indexOf(';')
    if (boundary < 0 || source.includes('\0')) throw new Error('Некорректный файл .mrs')
    const name = source.slice(0, boundary)
    const body = source.slice(boundary + 1)
    const comma = body.indexOf(',')
    const rows = comma === -1 ? body : body.slice(0, comma)
    const tail = comma === -1 ? '' : body.slice(comma + 1)
    if (tail.startsWith(marker)) {
        let data: unknown
        try {
            data = JSON.parse(tail.slice(marker.length))
        } catch {
            throw new Error('Повреждены данные состава .mrs')
        }
        const {legacyTypes, ...exact} = parseSchema(payloadSchema, data, 'Некорректный состав .mrs')
        if (
            !allowContours &&
            exact.routes.some((route) => 'kind' in route && route.kind === 'contour')
        )
            throw new Error('Контурные диаграммы в файлах .mrs не поддерживаются для этого прибора')
        const legacyRoutes = rows ? parseLegacyRows(rows, allowContours) : undefined
        if (legacyRoutes || legacyTypes) {
            if (
                name !== exact.name ||
                legacyRoutes?.length !== exact.routes.length ||
                (legacyTypes && legacyTypes.length !== legacyRoutes.length) ||
                legacyRoutes.some((legacy, index) => {
                    const {unitCode, type} = legacy
                    const expectedCode = exact.routes[index]?.unitCode
                    const exactRoute = exact.routes[index]
                    return (
                        (expectedCode !== undefined && expectedCode !== unitCode) ||
                        (legacyTypes !== undefined && legacyTypes[index] !== type) ||
                        (type === 3
                            ? !exactRoute ||
                              !('kind' in exactRoute) ||
                              exactRoute.mode !== legacy.mode ||
                              exactRoute.pointNo !== legacy.pointNo
                            : !!exactRoute && 'kind' in exactRoute)
                    )
                })
            )
                throw new Error('Части состава .mrs противоречат друг другу')
        }
        return {format: 'diezre', ...exact, ...(legacyRoutes ? {legacyRoutes} : {})}
    }
    if (tail.startsWith(familyMarker)) throw new Error('Версия файла .mrs не поддерживается')
    if (comma !== -1 && !/^(?:true|false);-?\d+;$/.test(tail))
        throw new Error('Некорректный список маршрутов .mrs')
    if (comma !== -1 && !allowLegacySettings)
        throw new Error('Настройки Legacy в файле .mrs пока не поддерживаются')
    return {format: 'legacy', name, routes: parseLegacyRows(rows, allowContours)}
}

/** Предлагает имя файла состава из названия задания. */
export function getRouteTaskMrsFileName(name: string) {
    const base = Array.from(name, (char) =>
        char.charCodeAt(0) < 32 || /[<>:"/\\|?*]/.test(char) ? '_' : char,
    )
        .join('')
        .slice(0, 119)
        .trim()
    const fileName = (base || 'Маршрут') + '.mrs'
    return /^(?:con|conin\$|conout\$|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])[. ]/i.test(fileName)
        ? '_' + fileName
        : fileName
}
