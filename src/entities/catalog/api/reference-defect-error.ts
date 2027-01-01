const messages: Record<string, string> = {
    ASSIGNMENT_CONFLICT:
        'Изменение несовместимо с действующим назначением. Проверьте цель и привязки состояния.',
    INVALID_CATEGORY_ID: 'Не удалось определить категорию для выбранного типа цели.',
    INVALID_TARGET_CLASS: 'Выберите тип целевого элемента.',
    GRAPH_CONFLICT: 'Справочник изменился. Откройте его заново и проверьте данные.',
    DUPLICATE_CATALOG_KEY: 'В справочнике уже есть состояние с таким названием.',
    INVALID_CATALOG_NAME: 'Проверьте название состояния.',
    CATEGORY_MISMATCH: 'Категория не соответствует выбранному типу или набору дефектов.',
    UNSUPPORTED_TARGET_CLASS: 'Сервер не поддерживает выбранный тип цели.',
    INVALID_TARGET_NUMBER: 'Введите целый номер цели от 1 до 32767.',
    SCOPE_UNRESOLVED: 'Не удалось определить область применения состояния.',
    REPAIR_JOB_UNRESOLVED: 'Проверьте выбранные работы в справочнике рекомендаций.',
    DUPLICATE_REPAIR_JOB: 'Одна и та же работа назначена несколько раз.',
    LOGICAL_FULCRUMS_INVALID: 'В правиле должны быть задействованы опоры с первой, без пропусков.',
    CATALOG_BINDING_UNVERIFIED: 'Не удалось подтвердить связь карточки с правилом.',
    SHARED_OR_EXPLICIT_BINDING:
        'Правило связано с несколькими карточками или входит в отдельный набор правил.',
    NOT_FOUND: 'Правило недоступно. Обновите справочник.',
    CATALOG_ITEM_NOT_FOUND: 'Карточка недоступна. Обновите справочник.',
    SHA_PARITY_UNVERIFIED: 'Сервер не смог проверить версию справочника дефектов.',
    READBACK_SHA_MISMATCH: 'Сервер отменил изменения из-за расхождения при проверке записи.',
    CATALOG_WRITE_FAILED: 'Сервер не смог сохранить карточку состояния.',
    AUTHENTICATED_OPERATOR_REQUIRED: 'Войдите в систему заново.',
}

/** Объясняет отказ при записи справочного состояния без технических кодов и контрольных сумм. */
export function referenceDefectError(error: unknown): string {
    const message = error instanceof Error ? error.message : ''
    const match = /DIAG_DEFECT_([A-Z_]+)(?::\s*(\d+))?/.exec(message)
    if (match?.[1] === 'ASSIGNMENT_CONFLICT') {
        const unit = /ASSIGNMENT_CONFLICT:\s*(DAT1\s+)?uid=(\d+)/.exec(message)
        if (unit)
            return unit[1]
                ? 'Изменение затрагивает сохранённую конфигурацию агрегата № ' +
                      unit[2] +
                      '. Сервер оставил состояние без изменений.'
                : 'Проверьте назначение и целевой элемент в агрегате № ' +
                      unit[2] +
                      '. Сервер оставил состояние без изменений.'
    }
    if (match?.[1] === 'PARAMETER_UNRESOLVED') {
        const code = match[2] ? ' с кодом ' + match[2] : ''
        return (
            'Не удалось однозначно определить диагностический параметр' +
            code +
            '. Проверьте его в справочнике и выберите заново.'
        )
    }
    if (match?.[1])
        return messages[match[1]] ?? 'Сервер отклонил изменение. Проверьте данные справочника.'
    return /[а-яё]/i.test(message) ? message : 'Проверьте связь с сервером и обновите справочник.'
}
