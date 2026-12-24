import {TabsContent} from '@/shared/ui/tabs'

export function OperationsCalculationsTab() {

    return (
        <TabsContent value="calculations" className="flex h-full w-full flex-col gap-4">
            <div className="min-h-0 flex-1">
                <div className="flex h-full gap-4">
                    <div className="flex min-h-0 flex-1 flex-col rounded-xl bg-white px-4 py-2 shadow-[0_1px_2px_rgb(0_0_0/0.1)]">

                    </div>

                    <div className="flex h-full min-w-125 flex-col gap-2 rounded-xl bg-white px-4 py-2 shadow-[0_1px_2px_rgb(0_0_0/0.1)]">
                        <div aria-label="Акустики" className="flex min-h-0 flex-1 flex-col">
                            <div className="flex items-center justify-between rounded-tl-lg rounded-tr-lg bg-blue-20 px-4">
                                <div className="mr-5 py-1.5 text-sm font-semibold">Акустики</div>
                            </div>
                            <div className="flex-1 overflow-y-auto rounded-bl-lg rounded-br-lg bg-gray-5 p-4">

                            </div>
                        </div>

                        <div>
                            <div className="flex items-center justify-between rounded-tl-lg rounded-tr-lg bg-blue-20 px-4">
                                <div className="py-1.5 text-sm font-semibold">Отображение</div>
                            </div>
                            <div className="rounded-bl-lg rounded-br-lg bg-gray-5 p-4">

                            </div>
                        </div>

                        <div>
                            <div className="flex items-center justify-between rounded-tl-lg rounded-tr-lg bg-blue-20 px-4">
                                <div className="py-1.5 text-sm font-semibold">Сборки</div>
                            </div>

                        </div>

                        <div>
                            <div className="flex items-center justify-between rounded-tl-lg rounded-tr-lg bg-blue-20 px-4">
                                <div className="py-1.5 text-sm font-semibold">Состояние</div>
                            </div>
                            <div className="rounded-bl-lg rounded-br-lg bg-gray-5 p-4">

                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </TabsContent>
    )
}
