import {z} from 'zod'

import {jsonObjectSchema, positiveIdSchema} from '@/shared/lib/validation'

import {directions, display, unwrap} from '../utils/utils'
import {editorConfigSchema} from './editor-config'
import type {EditorCapabilities} from './types'

function configSchema(id: number, capabilities?: EditorCapabilities) {
    const prefix = 'Функция №' + id + ': '
    return z
        .object({kind: z.string(), body: jsonObjectSchema})
        .refine(({body}) => positiveIdSchema.safeParse(body.fulcrumNo).success, {
            error: prefix + 'номер опоры должен быть положительным целым.',
            abort: true,
        })
        .refine(
            ({body}) =>
                Object.hasOwn(directions, display(body.direction)) &&
                !!display(body.mode, '').trim() &&
                !!display(body.units, '').trim(),
            {
                error: prefix + 'не заполнены направление, режим или единицы.',
                abort: true,
            },
        )
        .refine(({body}) => body.deviceType !== 'STD500' || capabilities?.std500 === true, {
            error: 'Не подтверждено сохранение СТД-500.',
            abort: true,
        })
        .refine(
            ({body}) =>
                body.deviceType !== 'STD500' ||
                (!!capabilities?.directions.includes(display(body.direction)) &&
                    !!capabilities?.modes.includes(display(body.mode))),
            {
                error: prefix + 'направление или режим отсутствует в возможностях СТД-500.',
                abort: true,
            },
        )
        .refine(
            ({kind, body}) =>
                body.deviceType !== 'STD500' ||
                (kind === 'standard' && !!body.legacyAggregateIdentity),
            {
                error: prefix + 'нужна каноническая конфигурация СТД-500.',
                abort: true,
            },
        )
        .refine(
            ({body}) =>
                body.deviceType === 'STD500' ||
                body.inputKind === 'Manual' ||
                positiveIdSchema.safeParse(body.unitChannelNo).success,
            {
                error: prefix + 'для записи без канала требуется отдельный приборный адаптер.',
                abort: true,
            },
        )
        .refine(
            ({body}) =>
                body.filterFreq == null ||
                z.number().nonnegative().safeParse(body.filterFreq).success,
            {
                error: prefix + 'частота фильтра должна быть неотрицательной.',
                abort: true,
            },
        )
        .refine(
            ({body}) =>
                !['Signal', 'Spectrum'].includes(display(body.inputKind)) ||
                body.size == null ||
                positiveIdSchema.safeParse(body.size).success,
            {
                error: prefix + 'размер реализации должен быть положительным целым.',
                abort: true,
            },
        )
        .refine(
            ({body}) =>
                !['Signal', 'Spectrum'].includes(display(body.inputKind)) ||
                z.number().positive().safeParse(body.upperFreq).success,
            {
                error: prefix + 'верхняя частота должна быть больше нуля.',
                abort: true,
            },
        )
        .refine(
            ({body}) =>
                !['Signal', 'Spectrum'].includes(display(body.inputKind)) ||
                z
                    .int()
                    .min(body.deviceType === 'STD3300' && body.inputKind === 'Signal' ? 0 : 1)
                    .safeParse(body.avgCount).success,
            {
                error: prefix + 'некорректное число усреднений.',
                abort: true,
            },
        )
        .refine(
            ({body}) =>
                body.inputKind !== 'Spectrum' ||
                (positiveIdSchema.safeParse(body.size).success &&
                    !!body.scale &&
                    !!body.frequencyBand),
            {
                error: prefix + 'не заполнены размер, шкала или полоса спектра.',
                abort: true,
            },
        )
}

/** Строит схему черновика с учётом подтверждённых сервером возможностей прибора. */
export function createDraftSchema(capabilities?: EditorCapabilities) {
    return z
        .object({
            name: z.string().refine((value) => !!value.trim(), 'Укажите название маршрута.'),
            items: z
                .array(z.object({id: z.number(), measurementConfig: editorConfigSchema}))
                .min(1, 'Для сохранения оставьте хотя бы одну функцию.'),
        })
        .superRefine((route, ctx) => {
            for (const [index, item] of route.items.entries()) {
                const parsed = unwrap(item.measurementConfig)
                if (!parsed) {
                    ctx.addIssue({
                        code: 'custom',
                        message: 'Не определён вариант конфигурации функции.',
                        path: ['items', index, 'measurementConfig'],
                    })
                    return
                }
                const result = configSchema(item.id, capabilities).safeParse(parsed)
                if (!result.success) {
                    ctx.addIssue({
                        code: 'custom',
                        message: result.error.issues[0]!.message,
                        path: ['items', index, 'measurementConfig'],
                    })
                    return
                }
            }
        })
}
