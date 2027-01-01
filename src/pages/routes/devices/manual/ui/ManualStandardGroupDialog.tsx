import {useId} from 'react'
import {Controller} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {SelectField} from '@/shared/ui/select-field'

import type {MeasureRoute} from '../../../model/types'
import {FulcrumSelector} from '../../../ui/FulcrumSelector'
import {routeAddLabel} from '../../../ui/RouteContextMenu'
import type {ManualStandardGroup} from '../api/manual-standard-repository'
import {
    useManualStandardGroupForm,
    type StandardGroupParent,
} from '../hooks/useManualStandardGroupForm'

/** Выбирает свободную опору или направление для генерации штатных функций. */
export function ManualStandardGroupDialog({
    route,
    parent,
    close,
    submit,
}: {
    route: MeasureRoute
    parent: StandardGroupParent
    close: () => void
    submit: (group: ManualStandardGroup) => void
}) {
    const id = useId()
    const form = useManualStandardGroupForm(route, parent, submit)

    return (
        <Dialog open onOpenChange={(open) => !open && close()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{routeAddLabel(parent)}</DialogTitle>
                    <DialogDescription>
                        {parent.kind === 'route'
                            ? 'Выберите свободную опору.'
                            : `Опора ${parent.fulcrumNo}`}
                    </DialogDescription>
                </DialogHeader>
                <form className="space-y-4" onSubmit={(event) => void form.submit(event)}>
                    {form.wholeFulcrum ? (
                        <Controller
                            name="fulcrumNo"
                            control={form.control}
                            rules={{validate: form.validateFulcrum}}
                            render={({field}) => (
                                <FulcrumSelector
                                    id={id}
                                    adding
                                    disabled={false}
                                    value={field.value}
                                    fulcrums={form.fulcrums}
                                    onChange={field.onChange}
                                    onBlur={field.onBlur}
                                    invalid={form.fulcrumOccupied}
                                    max={form.maxFulcrumNo}
                                />
                            )}
                        />
                    ) : (
                        <Controller
                            name="direction"
                            control={form.control}
                            rules={{validate: form.validateDirection}}
                            render={({field}) => (
                                <SelectField
                                    id={id}
                                    aria-label="Направление"
                                    placeholder="Выберите направление"
                                    value={field.value}
                                    onValueChange={field.onChange}
                                    onBlur={field.onBlur}
                                    ref={field.ref}
                                    options={form.directionOptions}
                                />
                            )}
                        />
                    )}
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={close}>
                            Отмена
                        </Button>
                        <Button type="submit" disabled={!form.canSubmit}>
                            Добавить
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
