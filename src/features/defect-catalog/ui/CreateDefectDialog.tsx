import {zodResolver} from '@hookform/resolvers/zod'
import {FormProvider, useForm} from 'react-hook-form'
import {toast} from 'sonner'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
} from '@/shared/ui/dialog'

import {defectPropertiesSchema as schema, type DefectProperties} from '../model/defect-properties'
import type {defectTargets} from '../model/defect-targets'
import {DefectPropertyFields} from './DefectPropertyFields'

export function CreateDefectDialog({
    targets,
    alternative,
    pending,
    close,
    save,
}: {
    targets: ReturnType<typeof defectTargets>
    alternative: boolean
    pending: boolean
    close: () => void
    save: (values: DefectProperties & {categoryId: number; alternative: boolean}) => void
}) {
    const form = useForm({
        resolver: zodResolver(schema),
        defaultValues: {name: '', targetClassId: 167, targetNumber: 1},
    })
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !pending) close()
            }}
        >
            <DialogContent showCloseButton={!pending}>
                <DialogTitle>Создание диагностического состояния</DialogTitle>
                <DialogDescription>
                    Набор «{alternative ? 'Дополнительные' : 'Основные'}»
                </DialogDescription>
                <form
                    noValidate
                    className="space-y-4"
                    onSubmit={form.handleSubmit(
                        (values) => {
                            const target = targets.find(
                                (t) => t.targetClassId === values.targetClassId,
                            )
                            if (!target) {
                                toast.warning('Выберите тип целевого элемента.')
                                return
                            }
                            save({
                                ...values,
                                categoryId: target.categoryId,
                                alternative,
                                targetNumber: values.targetNumber - 1,
                            })
                        },
                        (errors) => {
                            toast.warning(
                                errors.name?.message ?? 'Введите целый номер цели от 1 до 32767.',
                            )
                        },
                    )}
                >
                    <FormProvider {...form}>
                        <DefectPropertyFields targets={targets} pending={pending} />
                    </FormProvider>
                    <DialogFooter>
                        <Button type="button" disabled={pending} variant="outline" onClick={close}>
                            Отмена
                        </Button>
                        <Button type="submit" disabled={pending}>
                            Создать
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
