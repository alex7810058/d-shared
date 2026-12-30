export const paths = {
    home: '/',
    login: '/login',
    dataImport: '/data-import',
    measurementRoutes: '/routes',
    measurements: '/measurements',
    trends: '/trends',
    forecasts: '/forecasts',
    workOrders: '/work-orders',
    database: '/database',
    reports: '/reports',
    catalogs: '/catalogs',
    operations: '/operations',
    settings: '/settings',
} as const

export const catalogTabs = ['bearings', 'defects', 'diagnostic-params', 'repair-works'] as const

/** Проверяет, что адрес справочников содержит поддерживаемую вкладку. */
export function isCatalogTab(value: string | null): value is (typeof catalogTabs)[number] {
    return catalogTabs.some((tab) => tab === value)
}

/** Создаёт ссылку на свойства рабочего агрегата в основной области. */
export function databaseAggregateUrl(id: string | number, search = ''): string {
    const params = new URLSearchParams(search)
    params.set('node', `unit:${id}`)
    params.delete('tree')
    return `${paths.database}?${params.toString()}`
}

/** Открывает только что вставленный эталон, сохраняя выбор рабочей машины. */
export function databaseStandardUrl(nodeId: string, search = '') {
    const params = new URLSearchParams(search)
    params.set('tree', 'standards')
    params.set('referenceNode', nodeId)
    return `${paths.database}?${params.toString()}`
}

export const workspaceSections = [
    {path: paths.home, title: 'Главная', group: 'main'},
    {path: paths.dataImport, title: 'Приём данных', group: 'main'},
    {path: paths.measurementRoutes, title: 'Маршруты', group: 'main'},
    {path: paths.trends, title: 'Тренды', group: 'main'},
    {path: paths.forecasts, title: 'Прогнозы', group: 'main'},
    {path: paths.workOrders, title: 'Наряды', group: 'main'},
    {path: paths.database, title: 'Рабочая база', group: 'configuration'},
    {path: paths.reports, title: 'Отчёты', group: 'configuration'},
    {path: paths.catalogs, title: 'Справочники', group: 'configuration'},
    {path: paths.operations, title: 'Операции', group: 'service'},
    {path: paths.settings, title: 'Настройки', group: 'settings'},
] as const
