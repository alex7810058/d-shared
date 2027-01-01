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

import type {useStd500Editor} from '../hooks/useStd500Editor'

type Fields = {fulcrumNo: number; direction: 'Vert' | 'Horz' | 'Axial'}
export function RoutePasteTargetDialog({
    editor,
}: {
    editor: Pick<
        ReturnType<typeof useStd500Editor>,
        'chooseTarget' | 'busy' | 'clipboardKind' | 'setChooseTarget' | 'pasteToTarget'
    >
}) {
    const {
        register,
        control,
        handleSubmit,
        formState: {errors},
    } = useForm<Fields>({defaultValues: {fulcrumNo: 1, direction: 'Vert'}})
    return (
        <Dialog
            open={editor.chooseTarget}
            onOpenChange={(open) => {
                if (!editor.busy) editor.setChooseTarget(open)
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Выберите цель вставки</DialogTitle>
                    <DialogDescription>
                        Укажите опору и, для направления, направление назначения.
                    </DialogDescription>
                </DialogHeader>
                <form
                    onSubmit={handleSubmit((values) =>
                        editor.pasteToTarget(values.fulcrumNo, values.direction),
                    )}
                    className="space-y-4"
                >
                    <label htmlFor="paste-fulcrum" className="block">
                        Номер опоры
                        <Input
                            id="paste-fulcrum"
                            type="number"
                            {...register('fulcrumNo', {
                                valueAsNumber: true,
                                min: 1,
                                max: 32767,
                                validate: Number.isInteger,
                            })}
                        />
                    </label>
                    {errors.fulcrumNo && (
                        <p role="alert">Укажите целый номер опоры от 1 до 32767.</p>
                    )}
                    {editor.clipboardKind === 'direction' && (
                        <Controller
                            name="direction"
                            control={control}
                            render={({field}) => (
                                <label htmlFor="paste-direction" className="block">
                                    Направление
                                    <SelectField
                                        id="paste-direction"
                                        aria-label="Направление"
                                        value={field.value}
                                        onValueChange={field.onChange}
                                        options={[
                                            {value: 'Vert', label: 'Вертикальное'},
                                            {value: 'Horz', label: 'Горизонтальное'},
                                            {value: 'Axial', label: 'Осевое'},
                                        ]}
                                    />
                                </label>
                            )}
                        />
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => editor.setChooseTarget(false)}
                        >
                            Отмена
                        </Button>
                        <Button type="submit">Вставить</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
