import {Controller, useForm} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'

import type {useStd3300Clipboard} from '../hooks/useStd3300Clipboard'

/** Предлагает цель вставки и подтверждает замену группы перед серверной записью. */
export function Std3300PasteDialogs({editor}: {editor: ReturnType<typeof useStd3300Clipboard>}) {
    const {
        register,
        control,
        handleSubmit,
        formState: {errors},
    } = useForm<{fulcrumNo: number; direction: 'Vert' | 'Horz' | 'Axial'}>({
        defaultValues: {fulcrumNo: 1, direction: 'Vert'},
    })
    const open = !!editor.plan || !!editor.recovery || editor.chooseTarget || editor.collision
    return (
        <Dialog open={open} onOpenChange={(value) => !value && editor.cancel()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {editor.recovery
                            ? 'Проверьте сохранение вставки'
                            : editor.chooseTarget
                              ? 'Выберите цель вставки'
                              : editor.collision
                                ? 'В группе уже есть функции'
                                : 'Подтвердите вставку'}
                    </DialogTitle>
                    <DialogDescription>
                        {editor.recovery
                            ? 'Повторная запись заблокирована до проверки результата.'
                            : editor.collision
                              ? 'Замените группу целиком или добавьте скопированные функции к существующим.'
                              : editor.chooseTarget
                                ? 'Укажите опору и направление назначения.'
                                : `Будет добавлено функций ${editor.plan?.appendedItemCount ?? 0}, удалено ${editor.plan?.removedItemIds.length ?? 0}.`}
                    </DialogDescription>
                </DialogHeader>
                {editor.chooseTarget ? (
                    <form
                        className="space-y-4"
                        onSubmit={handleSubmit((value) =>
                            editor.pasteToTarget(value.fulcrumNo, value.direction),
                        )}
                    >
                        <label htmlFor="std3300-paste-fulcrum" className="grid gap-2">
                            Номер опоры
                            <Input
                                id="std3300-paste-fulcrum"
                                type="number"
                                {...register('fulcrumNo', {
                                    valueAsNumber: true,
                                    min: 1,
                                    max: 1000,
                                    validate: Number.isInteger,
                                })}
                            />
                        </label>
                        {errors.fulcrumNo && (
                            <p role="alert">Укажите целый номер опоры от 1 до 1000.</p>
                        )}
                        {editor.clipboardKind === 'direction' && (
                            <Controller
                                name="direction"
                                control={control}
                                render={({field}) => (
                                    <SelectField
                                        aria-label="Направление вставки"
                                        value={field.value}
                                        onValueChange={field.onChange}
                                        options={[
                                            {value: 'Vert', label: 'Вертикальное'},
                                            {value: 'Horz', label: 'Горизонтальное'},
                                            {value: 'Axial', label: 'Осевое'},
                                        ]}
                                    />
                                )}
                            />
                        )}
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={editor.cancel}>
                                Отмена
                            </Button>
                            <Button type="submit">Продолжить</Button>
                        </DialogFooter>
                    </form>
                ) : (
                    <DialogFooter
                        className={
                            editor.collision
                                ? 'sm:flex-wrap [&>button]:h-auto [&>button]:min-h-9 [&>button]:max-w-full [&>button]:whitespace-normal'
                                : undefined
                        }
                    >
                        {!editor.recovery && (
                            <Button
                                variant="outline"
                                disabled={editor.busy}
                                onClick={editor.cancel}
                            >
                                Отмена
                            </Button>
                        )}
                        {editor.recovery ? (
                            <Button disabled={editor.busy} onClick={() => void editor.verify()}>
                                Проверить сохранение
                            </Button>
                        ) : editor.collision ? (
                            <>
                                <Button
                                    variant="outline"
                                    onClick={() => editor.resolveCollision('allow-duplicate')}
                                >
                                    Добавить к существующим
                                </Button>
                                <Button onClick={() => editor.resolveCollision('replace')}>
                                    Заменить группу
                                </Button>
                            </>
                        ) : (
                            <Button disabled={editor.busy} onClick={() => void editor.confirm()}>
                                Вставить и сохранить
                            </Button>
                        )}
                    </DialogFooter>
                )}
            </DialogContent>
        </Dialog>
    )
}
