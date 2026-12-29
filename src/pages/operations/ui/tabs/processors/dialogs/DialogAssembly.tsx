import {useEffect} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {zodResolver} from '@hookform/resolvers/zod'
import {z} from 'zod'
import {type LucideIcon} from 'lucide-react'

import {cn} from '@/shared/lib/utils'
import type {useOperationsAssemblies} from '@/pages/operations/hooks/useOperationsAssemblies.ts'
import type {AssemblyRecord} from '@/pages/operations/model/assembly.ts'
import {operationIcons} from '@/pages/operations/ui/tabs/processors/processor-icons.ts'
import {Button} from '@/shared/ui/button.tsx'
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input.tsx'
import {Label} from '@/shared/ui/label.tsx'

const assemblySchema = z.object({
    name: z
        .string()
        .trim()
        .min(1, 'Имя обязательно')
        .max(255, 'Максимум 255 символов'),
    imageIndex: z.number().int().min(0),
})

type AssemblyFormValues = z.infer<typeof assemblySchema>

interface DialogAssemblyProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    mode: 'create' | 'edit' | 'copy'
    assembly: AssemblyRecord | null
    operations: ReturnType<typeof useOperationsAssemblies>
}

export function DialogAssembly({
    open,
    onOpenChange,
    mode,
    assembly,
    operations,
}: DialogAssemblyProps) {
    const {
        register,
        handleSubmit,
        formState: {errors},
        reset,
        setValue,
        control,
    } = useForm<AssemblyFormValues>({
        resolver: zodResolver(assemblySchema),
        defaultValues: {name: '', imageIndex: 0},
    })

    const currentImageIndex = useWatch({control, name: 'imageIndex'})

    useEffect(() => {
        if (open) {
            reset({
                name: mode === 'create' ? '' : (assembly?.name ?? ''),
                imageIndex: mode === 'create' ? 0 : (assembly?.imageIndex ?? 0),
            })
        }
    }, [open, mode, assembly, reset])

    const onSubmit = (data: AssemblyFormValues) => {
        if (mode === 'create') {
            operations.createMutation.mutate(data)
        } else if (mode === 'edit' && assembly) {
            operations.updateMutation.mutate({
                id: assembly.id,
                expectedRevision: assembly.revision,
                name: data.name,
                imageIndex: data.imageIndex,
                steps: operations.draftSteps,
            })
        } else if (mode === 'copy' && assembly) {
            operations.copyMutation.mutate({
                id: assembly.id,
                expectedRevision: assembly.revision,
                name: data.name,
            })
        }
    }

    const isPending =
        operations.createMutation.isPending ||
        operations.updateMutation.isPending ||
        operations.copyMutation.isPending

    const title =
        mode === 'create'
            ? 'Создание сборки'
            : mode === 'edit'
                ? 'Редактирование сборки'
                : 'Копирование сборки'
    const submitLabel = mode === 'create' ? 'Создать' : mode === 'edit' ? 'Сохранить' : 'Копировать'

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className="max-w-150 min-w-150"
                onOpenAutoFocus={(e) => e.preventDefault()}
            >
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 pt-1" noValidate>
                    <div className="space-y-2">
                        <Label className="text-md font-semibold" htmlFor="name">
                            Имя сборки
                        </Label>
                        <Input id="name" autoComplete="off" {...register('name')} />
                        {errors.name && (
                            <p className="text-sm text-red-500">{errors.name.message}</p>
                        )}
                    </div>

                    {mode !== 'copy' && (
                        <div className="space-y-2">
                            <Label className="text-md font-semibold">Иконка</Label>
                            <div className="flex flex-wrap gap-0.5">
                                {operationIcons.map((icon, index) => {
                                    const Icon: LucideIcon = icon
                                    return (
                                        <button
                                            key={index}
                                            type="button"
                                            onClick={() =>
                                                setValue('imageIndex', index, {shouldDirty: true})
                                            }
                                            className={cn(
                                                'p-1 size-8 rounded-lg flex items-center justify-center transition-colors hover:bg-gray-10 disabled:opacity-50 disabled:pointer-events-none',
                                                currentImageIndex === index && 'bg-blue-20!',
                                            )}
                                        >
                                            <Icon className="size-6" />
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    )}

                    <DialogFooter className="mt-6">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                            disabled={isPending}
                        >
                            Отмена
                        </Button>
                        <Button type="submit" disabled={isPending}>
                            {submitLabel}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}