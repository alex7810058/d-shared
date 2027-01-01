import {z} from 'zod'

import type {ExchangeTarget, RouteInventoryResult} from '../model/route-exchange'
import {parseExchangeReport} from './route-exchange-parsers'

const std3300DeviceInfoSchema = z.object({
    deviceModel: z.string().trim().min(1).optional().catch(undefined),
    deviceNumber: z.int().nonnegative().optional().catch(undefined),
    programVersion: z.int().min(0).max(0xffff).optional().catch(undefined),
})

/** Читает список памяти прибора, не превращая его номера в идентификаторы базы. */
export function parseRouteInventory(data: unknown, target: ExchangeTarget): RouteInventoryResult {
    const report = parseExchangeReport(data, target)
    const device = report.deviceReport
    const reasons = [...report.blockReasons]
    if (!device) return {state: 'error', routes: null, reasons}
    if (target.family === 'STD500')
        return {
            state: report.isSuccess ? 'partial' : 'error',
            routes: null,
            reasons: [
                ...reasons,
                'Формат списка памяти СТД-500 пока не описан в API. Автоматическое восстановление задания недоступно.',
            ],
        }
    const result = z
        .array(
            z.object({
                kind: z.string(),
                sourceRouteNumber: z.union([z.int().nonnegative(), z.literal([-1, -2, -4])]),
                sourceRouteName: z.string(),
                pointCount: z.int().nonnegative(),
                measuredPointCount: z.int().min(-1),
                routeInfoSemanticSha256: z
                    .string()
                    .regex(/^[a-f0-9]{64}$/i)
                    .optional()
                    .catch(undefined),
            }),
        )
        .safeParse(device.deviceRouteInventory)
    if (!result.success)
        return {
            state: 'partial',
            routes: null,
            reasons: [...reasons, 'Не удалось прочитать список маршрутов.'],
        }
    const routes = result.data.map((entry) => ({
        number: entry.sourceRouteNumber,
        name: entry.sourceRouteName.trim(),
        kind: entry.kind,
        pointCount: entry.pointCount,
        measuredPointCount: entry.measuredPointCount === -1 ? null : entry.measuredPointCount,
        routeInfoSemanticSha256: entry.routeInfoSemanticSha256,
    }))
    const state =
        !report.isSuccess || device.isSuccess !== true || reasons.length
            ? routes.length
                ? 'partial'
                : 'error'
            : routes.length
              ? 'ready'
              : 'empty'
    const {deviceModel, deviceNumber, programVersion} = std3300DeviceInfoSchema.parse(device)
    return {
        state,
        routes,
        reasons,
        device: {
            model: deviceModel,
            number: deviceNumber,
            programVersion:
                programVersion === undefined
                    ? undefined
                    : `${programVersion >> 8}.${programVersion & 0xff}`,
        },
    }
}
