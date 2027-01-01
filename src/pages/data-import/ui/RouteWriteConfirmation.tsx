import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

export function RouteWriteConfirmation({
    analyzer,
    route,
    busy,
    onCancel,
    onWrite,
}: {
    analyzer: string
    route: {routeName: string; pointCount?: number} | undefined
    busy: boolean
    onCancel: () => void
    onWrite: () => void
}) {
    return (
        <Dialog
            open={!!route}
            onOpenChange={(open) => {
                if (!open) onCancel()
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Записать маршрут в {analyzer}?</DialogTitle>
                    <DialogDescription>
                        Маршрут «{route?.routeName}»
                        {route?.pointCount === undefined ? '.' : `, точек: ${route.pointCount}.`}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button variant="outline" onClick={onCancel}>
                        Отмена
                    </Button>
                    <Button disabled={busy} onClick={onWrite}>
                        Записать маршрут
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
