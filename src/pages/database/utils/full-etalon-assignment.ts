import {apiIfaces, apiMethods, ApiResponseError} from '@/shared/api'

import {routePositionRefusals} from '../model/etalon-update-routes'

const refused = {
    ...routePositionRefusals,
    AGGREGATE_COPY_NAME_DUPLICATE:
        'Такое название уже используется в выбранном размещении. Полное присваивание не выполнено.',
    IDOK_P2I_APPLY_FORBIDDEN: 'Нет права на полное присваивание эталона.',
    [`Доступ запрещён: ${apiIfaces.unit}.${apiMethods.applyModernFullIdokP2I}`]:
        'Нет права на полное присваивание эталона.',
    IDOK_P2I_MODERN_PAYLOAD_MIGRATION_REQUIRED:
        'На сервере требуется обновление для полного присваивания.',
    IDOK_P2I_MULTIPLE_MAIN_ROUTES: 'У агрегата может быть только один основной маршрут.',
    IDOK_P2I_UNIT_NOT_FOUND: 'Агрегат больше недоступен для присваивания.',
    IDOK_P2I_SOURCE_IDENTITY_REQUIRED:
        'Для полного присваивания у эталона нужны постоянный идентификатор и название агрегата.',
    IDOK_P2I_TEMPLATE_INVALID: 'Не удалось прочитать поле «Эталон» для присваивания.',
    IDOK_P2F_SOURCE_ROUTE_SLOTS_UNVERIFIED: 'Не удалось определить три позиции маршрутов эталона.',
    IDOK_P2I_ROUTE_FULCRUM_UNRESOLVED:
        'В конфигурации эталона не найдена опора, указанная в маршруте.',
    IDOK_P2I_ETALON_NOT_FOUND: 'Эталон больше недоступен.',
    IDOK_P2F_ETALON_NOT_FOUND: 'Эталон больше недоступен.',
    IDOK_P2I_NO_MATCHING_TARGETS: 'Агрегат и подтверждённая связь с эталоном больше недоступны.',
    IDOK_P2F_NO_MATCHING_TARGETS:
        'Для полного присваивания требуется подтверждённая связь с эталоном.',
    IDOK_P2I_SOURCE_DEFECTS_UNSUPPORTED:
        'Не удалось сопоставить правила неисправностей эталона с новой конфигурацией.',
    IDOK_P2I_TARGET_DEFECTS_UNSUPPORTED:
        'Не удалось проверить текущие правила неисправностей рабочего агрегата.',
    IDOK_P2I_SOURCE_SCHEMES_UNSUPPORTED: 'Нужно согласовать перенос схем и рисунков эталона.',
    IDOK_P2I_TARGET_SCHEMES_UNSUPPORTED:
        'Нужно согласовать перенос схем и рисунков рабочего агрегата.',
    IDOK_P2I_TARGET_COMPATIBILITY_UNVERIFIED:
        'Не удалось проверить неисправности и схемы рабочего агрегата.',
    'Требуется токен авторизации': 'Войдите снова, чтобы применить эталон.',
    'Неверный или просроченный токен': 'Войдите снова, чтобы применить эталон.',
    'Токен не привязан к текущему клиенту': 'Войдите снова, чтобы применить эталон.',
}

/** Показывает указанную сервером причину, по которой план нельзя применить. */
export function fullEtalonAssignmentUnavailable(code: string): string {
    const reason = Object.hasOwn(refused, code) ? refused[code as keyof typeof refused] : undefined
    return reason ?? 'Сервер не подтвердил совместимость данных для полного присваивания.'
}

/** Расшифровывает результат запроса полного присваивания. */
export function fullEtalonAssignmentError(error: unknown): {
    kind: 'declined' | 'stale' | 'unknown'
    message: string
} {
    if (!(error instanceof ApiResponseError))
        return {kind: 'unknown', message: 'Не удалось проверить полное присваивание.'}
    if (
        /^IDOK_P2I_(?:TRANSACTION_READBACK_MISMATCH|ROUTE_BINDING_MISMATCH|PRIOR_ROUTE_READBACK_INVALID|DEVICE_BINDING_READBACK_INVALID|ROUTE_READBACK_INVALID)(?::\d+)?$/.test(
            error.message,
        )
    )
        return {
            kind: 'declined',
            message: 'Сервер отменил присваивание при проверке данных и привязок маршрутов.',
        }
    if (Object.hasOwn(refused, error.message))
        return {kind: 'declined', message: fullEtalonAssignmentUnavailable(error.message)}
    if (
        /^(?:IDOK_P2F_REVISION_CONFLICT|IDOK_P2I_(?:FROZEN_P2F_CANDIDATE_CHANGED|ETALON_REVISION_OR_ARCHIVE_CHANGED|UNITID_ALREADY_EXISTS)|IDOK_P2[FI]_[A-Z_]*DIALOG_NOT_TRIGGERED|could not serialize access)(?:$|:| )/.test(
            error.message,
        )
    )
        return {
            kind: 'stale',
            message: 'Данные изменились. Получите новый предпросмотр полного присваивания.',
        }
    if (
        /^IDOK_P2F_SOURCE_|^IDOK_P1_(?:SOURCE|NESTED_OWNERSHIP)|^IDOK_P2[BCDE]_/.test(error.message)
    )
        return {
            kind: 'declined',
            message: 'Снимок эталона не подготовлен для полного присваивания.',
        }
    return {kind: 'unknown', message: 'Не удалось проверить полное присваивание.'}
}
