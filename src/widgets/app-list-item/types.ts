import type {ReactNode} from 'react'

/** Содержимое пункта списка или дерева. */
export type AppListItemProps = {
    /** Содержимое слева. */
    prepend?: ReactNode
    /** Основное содержимое. */
    children: ReactNode
    /** Содержимое справа. */
    append?: ReactNode
    /** Компактный вариант для дерева. */
    size?: 'sm'
}
