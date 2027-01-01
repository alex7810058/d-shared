import {useRef} from 'react'

import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'

import {useSchemeImageUpload} from '../../hooks/useSchemeImageUpload'

export function SchemeImageControls({
    image,
    onChange,
    onPendingChange,
    blockLabel,
    disabled,
}: {
    blockLabel?: string
    disabled?: boolean
    image: string
    onChange: (value: string) => void
    onPendingChange?: (pending: boolean) => void
}) {
    const fileInput = useRef<HTMLInputElement>(null)
    const {pending, error, upload, scale, cancel, remove} = useSchemeImageUpload(
        onChange,
        onPendingChange,
    )
    return (
        <div
            className={
                blockLabel && image
                    ? 'flex flex-wrap items-center gap-2'
                    : 'w-fit max-w-full space-y-2'
            }
        >
            {(!image || blockLabel) && (
                <>
                    {!image && (
                        <div className="flex h-34.5 w-87 max-w-full items-center justify-center bg-[#f8f9fa] text-sm text-black">
                            Изображение отсутствует
                        </div>
                    )}
                    <Button
                        type="button"
                        className={
                            blockLabel
                                ? undefined
                                : 'h-10 rounded-lg bg-[#2f7bff] px-4 text-sm font-semibold text-white hover:bg-[#256be4]'
                        }
                        disabled={disabled}
                        onClick={() => fileInput.current?.click()}
                    >
                        {image ? 'Заменить изображение' : 'Загрузить изображение'}
                    </Button>
                    <Input
                        ref={fileInput}
                        className="hidden"
                        hidden
                        aria-label={blockLabel ?? 'Загрузить изображение'}
                        tabIndex={-1}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/bmp,.bmp"
                        onChange={(event) => {
                            upload(event.target.files?.[0])
                            event.target.value = ''
                        }}
                    />
                </>
            )}
            {image && (
                <Button
                    type="button"
                    variant={blockLabel ? 'outline' : 'default'}
                    size={blockLabel ? 'default' : 'sm'}
                    className={
                        blockLabel
                            ? undefined
                            : 'h-6 w-39 rounded bg-[#ff1f32] px-3 text-xs font-semibold text-white hover:bg-[#e0192b]'
                    }
                    disabled={disabled}
                    onClick={remove}
                >
                    Удалить изображение
                </Button>
            )}
            {error && <p role="alert">{error}</p>}
            <Dialog
                open={!!pending}
                onOpenChange={(open) => {
                    if (!open) cancel()
                }}
            >
                <DialogContent>
                    <DialogTitle>Уменьшить изображение?</DialogTitle>
                    <DialogDescription>
                        Изображение больше 800 × 600 пикселей. Оно будет уменьшено с сохранением
                        пропорций.
                    </DialogDescription>
                    <div className="flex gap-2">
                        <Button type="button" onClick={scale}>
                            Уменьшить
                        </Button>
                        <Button type="button" variant="outline" onClick={cancel}>
                            Отмена
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
