import {getInstanceByDom} from 'echarts/core'
import {useLayoutEffect, useState} from 'react'
import {toast} from 'sonner'

import {defaultPage, type TrendPage} from '../model/trend-page'

export type Line = {
    label: string
    unit?: string
    smoothed?: boolean
    forecast?: boolean
    source: {color: string; stroke?: string | number[]}
    upperLimit?: number
    key: string
}

export type TrendSnapshot = {image: string; rows: Line[]; active: Line}

/** Снимает график в выбранном масштабе. Системное окно вызывается после загрузки изображения. */
export function useTrendPrint(plot: HTMLElement | null, rows: Line[], active: Line) {
    const [page, setPage] = useState(defaultPage)
    const [setup, setSetup] = useState(false)
    const [preview, setPreview] = useState<TrendSnapshot>()
    const [printing, setPrinting] = useState<TrendSnapshot>()
    function capture() {
        const element = plot?.querySelector<HTMLElement>('[data-trend-canvas]')
        try {
            const url =
                element &&
                getInstanceByDom(element)?.getDataURL({
                    type: 'png',
                    pixelRatio: 2,
                    backgroundColor: '#fff',
                })
            if (url) return {image: url, rows, active}
        } catch {
            // Например, график уже закрыт или браузеру не хватило памяти на изображение.
        }
        toast.error('Не удалось подготовить график к печати')
    }
    useLayoutEffect(() => {
        if (!printing) return
        const done = () => setPrinting(undefined)
        window.addEventListener('afterprint', done)
        return () => window.removeEventListener('afterprint', done)
    }, [printing])
    function failed() {
        setPrinting(undefined)
        toast.error('Не удалось напечатать тренд')
    }
    return {
        page,
        setup,
        preview,
        printing,
        failed,
        showSetup: () => setSetup(true),
        closeSetup: () => setSetup(false),
        savePage: (next: TrendPage) => {
            setPage(next)
            setSetup(false)
        },
        showPreview: () => setPreview(capture()),
        closePreview: () => setPreview(undefined),
        print: () => setPrinting(preview ?? capture()),
        printReady: () => {
            try {
                window.print()
            } catch {
                failed()
            }
        },
    }
}
