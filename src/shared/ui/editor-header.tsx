import type {ReactNode, Ref} from 'react'

import {Button} from './button'
import {PageHeader} from './page-header'

/** Оставляет название и действия над прокручиваемыми полями формы. */
export function EditorHeader({
    title,
    headingRef,
    prefix,
    children,
}: {
    title: string
    headingRef?: Ref<HTMLHeadingElement>
    prefix?: ReactNode
    children?: ReactNode
}) {
    return (
        <PageHeader
            className="shrink-0 border-b border-gray-200 pb-3"
            rowClassName="min-h-8 items-start gap-x-4 gap-y-2"
            heading={
                <div className="flex min-w-0 flex-[1_1_12rem] flex-wrap items-baseline gap-x-3">
                    {prefix}
                    <h2
                        ref={headingRef}
                        tabIndex={headingRef ? -1 : undefined}
                        title={title}
                        className="line-clamp-2 min-w-0 text-xl leading-8 font-semibold wrap-anywhere"
                    >
                        {title}
                    </h2>
                </div>
            }
            actions={children}
        />
    )
}

/** Показывает отмену и отправку формы в одном порядке. */
export function EditorActions({
    onCancel,
    cancelDisabled,
    submitDisabled,
    submitLabel,
}: {
    onCancel: () => void
    cancelDisabled: boolean
    submitDisabled: boolean
    submitLabel: string
}) {
    return (
        <div className="ml-auto flex flex-wrap justify-end gap-2">
            <Button
                type="button"
                variant="outline"
                className="catalog-action-outline"
                disabled={cancelDisabled}
                onClick={onCancel}
            >
                Отмена
            </Button>
            <Button type="submit" className="catalog-action-primary" disabled={submitDisabled}>
                {submitLabel}
            </Button>
        </div>
    )
}
