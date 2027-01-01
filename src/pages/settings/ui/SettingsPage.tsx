import {Info, LogOut} from 'lucide-react'
import {useRef, useState} from 'react'
import {FormProvider} from 'react-hook-form'

import {requestLogout, useSessionStore} from '@/entities/session'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {PageHeader} from '@/shared/ui/page-header'
import {ScrollArea} from '@/shared/ui/scroll-area'
import {SectionTabsList, SectionTabsTrigger, Tabs, TabsContent} from '@/shared/ui/tabs'

import {useApplicationOptions} from '../hooks/useApplicationOptions'
import {AboutDialog} from './AboutDialog'
import {AppearanceFields} from './AppearanceFields'
import {ConfigurationFields} from './ConfigurationFields'
import {GeneralFields} from './GeneralFields'

const tabs = [
    ['general', 'Общие'],
    ['appearance', 'Вид'],
    ['configuration', 'Конфигурация'],
    ['plugins', 'Дополнения'],
] as const

/** Открывает настройки рабочего места независимо от выбранного агрегата. */
export function SettingsPage() {
    const userId = useSessionStore((state) => state.user?.id)
    const sessionId = useSessionStore((state) => state.sessionId)
    // Смена токена сохраняет сеанс. Повторный вход даже того же оператора начинает новый черновик.
    const [draft, setDraft] = useState({sessionId, revision: 0})
    if (draft.sessionId !== sessionId) setDraft({sessionId, revision: draft.revision + 1})
    if (userId === undefined || !sessionId) return null
    return (
        <SettingsWorkspace
            key={`${userId}-${draft.revision}`}
            userId={userId}
            sessionId={sessionId}
        />
    )
}

function SettingsWorkspace({userId, sessionId}: {userId: number; sessionId: symbol}) {
    const {form, tab, setTab, status, submit, cancel} = useApplicationOptions(userId, sessionId)
    return (
        <Tabs
            value={tab}
            onValueChange={setTab}
            className="font-ui text-ink min-h-full min-w-0 gap-0 bg-[var(--workspace-window,var(--workspace-bg))] sm:h-full"
        >
            <PageHeader
                title="Настройки"
                titleClassName="type-heading"
                className="border-gray-10 shrink-0 border-b bg-white px-[clamp(16px,3.34vw,64px)] pt-8 pb-2"
                rowClassName="items-center gap-x-6 gap-y-3"
                actions={<SettingsActions />}
            >
                <SectionTabsList aria-label="Настройки" className="mt-4">
                    {tabs.map(([value, name]) => (
                        <SectionTabsTrigger key={value} value={value}>
                            {name}
                        </SectionTabsTrigger>
                    ))}
                </SectionTabsList>
            </PageHeader>
            <FormProvider {...form}>
                <form noValidate onSubmit={submit} className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <ScrollArea
                        key={tab}
                        orientation="vertical"
                        className="min-h-0 flex-1"
                        viewportClassName="[&>div]:block!"
                        contentClassName="px-[clamp(12px,1.67vw,32px)] py-6"
                    >
                        <div className="rounded-lg bg-white px-[clamp(12px,1.67vw,32px)] py-6">
                            <div className="max-w-[60rem]">
                                <TabsContent value="general">
                                    <GeneralFields />
                                </TabsContent>
                                <TabsContent value="appearance">
                                    <AppearanceFields />
                                </TabsContent>
                                <TabsContent value="configuration">
                                    <ConfigurationFields status={status} />
                                </TabsContent>
                                <TabsContent value="plugins">
                                    <DataState
                                        title="Нет подключённых дополнений"
                                        className="items-center border-0 bg-transparent p-0"
                                    />
                                </TabsContent>
                            </div>
                        </div>
                    </ScrollArea>
                    <footer className="border-gray-10 flex shrink-0 flex-wrap justify-end gap-3 border-t bg-white px-[clamp(16px,3.34vw,64px)] py-4">
                        <Button
                            type="button"
                            className="min-w-24"
                            variant="outline"
                            onClick={cancel}
                        >
                            Отмена
                        </Button>
                        <Button type="submit" className="min-w-28">
                            Сохранить
                        </Button>
                    </footer>
                </form>
            </FormProvider>
        </Tabs>
    )
}

function SettingsActions() {
    const aboutTrigger = useRef<HTMLButtonElement>(null)
    const [open, setOpen] = useState(false)
    return (
        <div className="flex flex-wrap items-center gap-3">
            <Button
                type="button"
                variant="secondary"
                size="sm"
                className="bg-gray-5 hover:bg-accent-10 font-normal"
                ref={aboutTrigger}
                aria-haspopup="dialog"
                onClick={() => setOpen(true)}
            >
                <Info aria-hidden="true" className="size-5" strokeWidth={1.6} />
                О программе
            </Button>
            <Button type="button" size="sm" onClick={requestLogout}>
                <LogOut aria-hidden="true" />
                Выйти
            </Button>
            <AboutDialog
                open={open}
                onOpenChange={setOpen}
                onCloseAutoFocus={() => aboutTrigger.current?.focus()}
            />
        </div>
    )
}
