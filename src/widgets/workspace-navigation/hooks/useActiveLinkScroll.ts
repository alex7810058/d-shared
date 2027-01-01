import {useLayoutEffect, useRef} from 'react'

/** При переходе между разделами прокручивает меню до активной ссылки. */
export function useActiveLinkScroll(pathname: string) {
    const active = useRef<HTMLAnchorElement>(null)
    useLayoutEffect(() => {
        active.current?.scrollIntoView({block: 'nearest'})
    }, [pathname])
    return active
}
