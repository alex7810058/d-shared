export const apiIfaces = {
    /** Служебный интерфейс регистрации приложения в API. */
    sys: 'sys',
    /** Пользователи и вход в приложение. */
    user: 'user',
    /** Frontend-контракт ДИЭС: оборудование, маршруты и диагностика. */
    diaes: 'diaes',
    /** Сохранённые результаты диагностики. */
    diagnosisRun: 'diagnosis_run',
    /** Сохранённые данные диагностического отчёта. */
    report: 'report',
    /** Приборные операции и возможности API-сервера. */
    hub: 'hub',
    /** Серверный справочник моделей приборов. */
    deviceModel: 'deviceModel',
    /** Рабочие агрегаты и эталоны R13. */
    unit: 'unit',
    /** Изображения функциональной и кинематической схем агрегата. */
    unitPicture: 'unitPicture',
    /** Иерархия мест размещения агрегатов. */
    unitPlacement: 'unitPlacement',
    /** Каталоги, включая каталог эталонов unit_template. */
    catalog: 'catalog',
    /** Категории элементов каталога. */
    catalogCategory: 'catalog_category',
    /** Элементы справочников. */
    catalogItem: 'catalog_item',
    /** Плоский список элементов каталога (подшипники, ремонтные работы). */
    catalogItemBase: 'catalog_item_base',
} as const
