export type AppTreeItem = {
    id?: number | string
    unitid?: string
    /** Что показать пользователю. */
    label: string
    /** Куда ведёт ссылка. */
    href: string
    /** Дочерние элементы. Отсутствие или пустой массив = лист. */
    children?: AppTreeItem[]
    /** Папка (есть children) или лист. */
    kind?: 'folder' | 'item'
}
