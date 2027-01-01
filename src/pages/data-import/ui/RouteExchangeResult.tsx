import {useEffect, useRef} from 'react'
import {toast} from 'sonner'

import type {RouteExchangeModel} from '../hooks/useRouteExchange'
import {Std3300InventoryDeletePanel} from './Std3300InventoryDeletePanel'
import {Std3300RouteInventory} from './Std3300RouteInventory'

export function RouteExchangeResult({exchange}: {exchange: RouteExchangeModel}) {
    const {stage, upload, inventory, preview} = exchange
    const completed = (!stage || stage === 'done') && !exchange.busy
    const notice = completed
        ? exchange.error
            ? {type: 'error' as const, message: exchange.error, details: ''}
            : inventory && (inventory.state === 'error' || inventory.state === 'partial')
              ? {
                    type: inventory.state === 'error' ? ('error' as const) : ('warning' as const),
                    message:
                        inventory.state === 'error'
                            ? 'Не удалось прочитать список маршрутов'
                            : 'Список маршрутов получен не полностью',
                    details: inventory.reasons.join('\n'),
                }
              : !inventory && !preview && upload
                ? {
                      type:
                          upload.state === 'ready'
                              ? ('success' as const)
                              : upload.state === 'error'
                                ? ('error' as const)
                                : ('warning' as const),
                      message: upload.message,
                      details: upload.reasons.join('\n'),
                  }
                : preview
                  ? {
                        type: 'success' as const,
                        message: 'Маршрут проверен, анализатор подключён',
                        details: `Маршрутов: ${preview.selectedRouteCount}. Точек измерения: ${preview.physicalPointCount}.`,
                    }
                  : inventory && inventory.state === 'ready'
                    ? {
                          type: 'success' as const,
                          message: 'Список маршрутов получен из анализатора',
                          details: '',
                      }
                    : inventory && inventory.state === 'empty'
                      ? {
                            type: 'warning' as const,
                            message: 'В анализаторе нет маршрутов',
                            details: '',
                        }
                      : null
        : null
    const noticeType = notice?.type
    const noticeMessage = notice?.message
    const noticeDetails = notice?.details
    const toastId = useRef<string | number | undefined>(undefined)
    useEffect(() => {
        if (stage && stage !== 'done') {
            const title =
                stage === 'preparing'
                    ? 'Подготовка передачи…'
                    : stage === 'checking'
                      ? 'Проверка маршрута…'
                      : stage === 'writing'
                        ? 'Запись маршрута в анализатор…'
                        : 'Чтение списка маршрутов…'
            toastId.current = toast.loading(title, {id: toastId.current})
        } else if (noticeType && noticeMessage) {
            toastId.current = toast[noticeType](noticeMessage, {
                id: toastId.current,
                description: noticeDetails || undefined,
                duration: upload?.writeLocked ? Infinity : undefined,
            })
        } else if (toastId.current !== undefined) {
            toast.dismiss(toastId.current)
            toastId.current = undefined
        }
    }, [stage, noticeType, noticeMessage, noticeDetails, upload?.writeLocked])
    useEffect(
        () => () => {
            if (toastId.current !== undefined) toast.dismiss(toastId.current)
            toastId.current = undefined
        },
        [],
    )
    if ((stage && stage !== 'done') || exchange.busy) return null
    if (!inventory) return null
    if (exchange.deleteSupported && inventory.state === 'ready')
        return (
            <Std3300InventoryDeletePanel
                inventory={inventory}
                onDelete={(numbers) => exchange.deleteInventoryRoutes(inventory, numbers)}
            />
        )
    return <Std3300RouteInventory inventory={inventory} />
}
