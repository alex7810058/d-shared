const dragThreshold = 4

/** Подключает перетаскивание спектра и отличает его от одиночного и двойного щелчка. */
export function listenForSpectrumPan(
    element: HTMLElement,
    startPan: (event: PointerEvent) => ((deltaX: number) => void) | undefined,
    confirmPoint?: (event: MouseEvent) => void,
) {
    const controller = new AbortController()
    const options = {capture: true, signal: controller.signal}
    let drag:
        | {
              id: number
              buttonMask: number
              x: number
              y: number
              move: (deltaX: number) => void
          }
        | undefined
    let suppressClick = false
    let suppressDoubleClick = false

    element.addEventListener(
        'pointerdown',
        (event) => {
            if (drag) return
            suppressClick = false
            if (
                event.pointerType !== 'mouse' ||
                (event.button !== 0 && !(event.button === 2 && event.ctrlKey))
            )
                return
            const move = startPan(event)
            if (!move || !(event.target instanceof Element)) return
            drag = {
                id: event.pointerId,
                buttonMask: event.button === 0 ? 1 : 2,
                x: event.clientX,
                y: event.clientY,
                move,
            }
            event.target.setPointerCapture?.(event.pointerId)
        },
        options,
    )
    element.addEventListener(
        'pointermove',
        (event) => {
            if (drag?.id !== event.pointerId) return
            if (!(event.buttons & drag.buttonMask)) {
                drag = undefined
                return
            }
            const deltaX = event.clientX - drag.x
            if (!suppressClick) {
                if (Math.hypot(deltaX, event.clientY - drag.y) <= dragThreshold) return
                suppressClick = true
            }
            drag.x = event.clientX
            drag.move(deltaX)
        },
        options,
    )

    const finish = (event: PointerEvent) => {
        if (drag?.id === event.pointerId) drag = undefined
    }
    element.addEventListener('pointerup', finish, options)
    element.addEventListener('pointercancel', finish, options)
    element.addEventListener('lostpointercapture', finish, options)
    const suppressClickAfterDrag = (event: MouseEvent) => {
        if (event.detail === 0) return
        if (!suppressClick) {
            if (event.type === 'click' && event.detail === 1) suppressDoubleClick = false
            return
        }
        suppressClick = false
        // Браузер может засчитать остановленный щелчок в составе двойного.
        suppressDoubleClick = event.type === 'click'
        event.preventDefault()
        event.stopImmediatePropagation()
    }
    element.addEventListener('click', suppressClickAfterDrag, options)
    element.addEventListener('auxclick', suppressClickAfterDrag, options)
    if (confirmPoint)
        element.addEventListener(
            'dblclick',
            (event) => {
                const suppress = suppressClick || suppressDoubleClick
                suppressDoubleClick = false
                if (
                    suppress ||
                    event.button !== 0 ||
                    event.ctrlKey ||
                    event.altKey ||
                    event.metaKey ||
                    event.shiftKey
                )
                    return
                confirmPoint(event)
            },
            options,
        )

    return () => controller.abort()
}
