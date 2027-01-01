import {ExternalLink} from 'lucide-react'

import {Badge} from '@/shared/ui/badge'
import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import {version} from '../../../../package.json'

/** Показывает сведения о текущей сборке ДИЭС и контакты правообладателя. */
export function AboutDialog({
    open,
    onOpenChange,
    onCloseAutoFocus,
}: {
    open: boolean
    onOpenChange: (open: boolean) => void
    onCloseAutoFocus?: () => void
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                onCloseAutoFocus={onCloseAutoFocus}
                className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] p-4 sm:max-w-[700px] [&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-6"
            >
                <DialogHeader>
                    <DialogTitle className="-mx-4 -mt-4 h-14 min-h-14 py-0">
                        О программе
                    </DialogTitle>
                </DialogHeader>
                <div className="text-ink grid gap-x-8 gap-y-6 overflow-y-auto text-base leading-[21px] min-[732px]:grid-cols-[280px_minmax(0,1fr)]">
                    <div className="flex flex-col items-start gap-4 min-[732px]:min-h-[225px]">
                        <DialogDescription className="text-ink text-lg leading-[22px] font-medium">
                            Система диагностирования вращающего оборудования
                        </DialogDescription>
                        <Badge className="bg-blue-10 text-blue-80 h-[25px] text-base font-normal">
                            Версия {version}
                        </Badge>
                        <p className="text-ink-muted mt-auto text-sm leading-4">
                            АО&nbsp;«ПРОМСЕРВИС».
                            <br />
                            Все&nbsp;права защищены 1996–2026
                        </p>
                    </div>
                    <dl className="flex min-w-0 flex-col gap-4">
                        <div>
                            <dt className="text-ink-muted mb-1 text-sm leading-4">Адрес:</dt>
                            <dd>
                                433502, Россия, Ульяновская область, г.&nbsp;Димитровград,
                                ул.&nbsp;50 лет Октября, 112
                            </dd>
                        </div>
                        <div>
                            <dt className="text-ink-muted mb-1 text-sm leading-4">Телефон:</dt>
                            <dd>(84235) 4-58-32, 4-47-72</dd>
                        </div>
                        <div className="border-stroke flex flex-wrap justify-between gap-x-3 gap-y-1 border-t pt-4">
                            <dt>Веб-сайт</dt>
                            <dd>
                                <a
                                    className="text-link inline-flex items-center gap-2 underline-offset-2 hover:underline"
                                    href="https://vibro.promservis.ru"
                                    rel="noopener noreferrer"
                                    target="_blank"
                                >
                                    vibro.promservis.ru
                                    <ExternalLink aria-hidden="true" className="size-4" />
                                </a>
                            </dd>
                        </div>
                        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                            <dt>Электронная почта</dt>
                            <dd>
                                <a
                                    className="text-link underline-offset-2 hover:underline"
                                    href="mailto:diagnost@promservis.ru"
                                    rel="noopener noreferrer"
                                    target="_blank"
                                >
                                    diagnost@promservis.ru
                                </a>
                            </dd>
                        </div>
                    </dl>
                </div>
                <DialogFooter className="flex-row justify-end">
                    <DialogClose asChild>
                        <Button type="button" className="min-w-24" size="sm">
                            ОК
                        </Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
