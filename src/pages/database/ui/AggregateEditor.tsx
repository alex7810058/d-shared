import {Info, Trash2} from 'lucide-react'
import {useState} from 'react'

import {displayMachineId} from '@/entities/machine-properties'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogTitle, DialogDescription} from '@/shared/ui/dialog'
import {PageHeader} from '@/shared/ui/page-header'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import type {StandardEditor} from '../api/standard-draft'
import {useAggregateEditor} from '../hooks/useAggregateEditor'
import {useAggregateNavigation} from '../hooks/useAggregateEditorGuard'
import {useLatestFulcrumVibrations} from '../hooks/useLatestFulcrumVibrations'
import {schemeImage} from '../utils/aggregate-schemes'
import {textValue} from '../utils/utils'
import {BlockNameButton} from './BlockNameButton'
import {BlockTabs} from './BlockTabs'
import {RemovalDescription} from './common/RemovalDescription'
import {AggregateSchemes} from './schemes/AggregateSchemes'

export function AggregateEditor({
    original,
    standard,
}: {
    original: AggregateDraft
    standard?: StandardEditor
}) {
    const editor = useAggregateEditor(original, standard)
    const blocker = useAggregateNavigation(editor.guarded)
    const title = standard
        ? [
              displayMachineId(textValue(editor.draft.unitid)),
              editor.draft.name || standard.details.name,
          ]
              .filter(Boolean)
              .join(' · ')
        : `${displayMachineId(textValue(original.unitid))} · ${editor.draft.name}`
    const hasScheme = (['functional', 'cinematic'] as const).some((kind) =>
        schemeImage(editor.draft, kind, editor.schemes.images),
    )
    const vibrations = useLatestFulcrumVibrations(standard ? undefined : editor.draft, hasScheme)
    const [deletingBlock, setDeletingBlock] = useState<{id: string; name: string} | null>(null)
    return (
        <div
            aria-label="Редактор агрегата"
            className="flex min-h-full flex-col bg-white text-base leading-6 text-black [overflow-anchor:none]"
        >
            <PageHeader
                title={title}
                titleClassName="text-2xl leading-normal font-normal"
                className="border-b bg-white p-4"
                rowClassName="items-start gap-3"
                subtitle={
                    <p className="text-muted-foreground text-sm">
                        {standard ? 'Эталон' : 'Рабочая база'}
                    </p>
                }
                actions={
                    <div className="ml-auto max-w-full space-y-2 text-right">
                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={editor.busy}
                                onClick={editor.cancel}
                            >
                                Отмена
                            </Button>
                            <Button
                                type="button"
                                className={
                                    !editor.dirty
                                        ? 'disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100'
                                        : undefined
                                }
                                disabled={!editor.canSave}
                                onClick={editor.save}
                            >
                                {editor.busy ? 'Сохранение…' : 'Сохранить'}
                            </Button>
                        </div>
                        <div className="space-y-2 text-sm" aria-live="polite">
                            <p className="min-h-5">
                                {editor.dirty && (
                                    <>
                                        <Info
                                            aria-hidden="true"
                                            className="text-icon mr-2 inline-block size-4"
                                        />
                                        Есть несохранённые изменения
                                    </>
                                )}
                            </p>
                        </div>
                    </div>
                }
            />
            <div className="min-w-0 flex-1">
                <fieldset disabled={editor.busy}>
                    {editor.schemes.status === 'error' && (
                        <p className="p-4">Не удалось загрузить изображения схем.</p>
                    )}
                    <AggregateSchemes
                        unit={editor.draft}
                        revision={editor.revision}
                        standardNodeId={standard?.nodeId}
                        vibrations={vibrations}
                        onChange={editor.change}
                        images={editor.schemes.images}
                        imageStatus={editor.schemes.status}
                        onImageChange={
                            editor.schemes.status === 'ready' ? editor.schemes.set : undefined
                        }
                        onImagePendingChange={editor.schemes.setPending}
                    />
                </fieldset>
                <div
                    key={editor.resetRevision}
                    className="grid min-w-0 gap-3 p-4 lg:grid-cols-[minmax(7rem,calc(9.5rem+20px))_minmax(0,1fr)]"
                >
                    <aside aria-label="Блоки агрегата" className="min-w-0">
                        <fieldset disabled={editor.busy} className="min-w-0 space-y-2">
                            <h2 className="text-lg leading-7 font-semibold">Блоки</h2>
                            {editor.draft.blocks.map((block) => (
                                <div
                                    key={block.id}
                                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1"
                                >
                                    <BlockNameButton
                                        name={textValue(block.name) || block.id}
                                        selected={editor.block?.id === block.id}
                                        onSelect={() => editor.selectBlock(block.id)}
                                        unitId={standard ? undefined : original.id}
                                        blockId={block.id}
                                        guarded={editor.guarded}
                                    />
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Удалить блок ${textValue(block.name) || block.id}`}
                                        title="Удалить блок"
                                        onClick={() =>
                                            setDeletingBlock({
                                                id: block.id,
                                                name: textValue(block.name) || block.id,
                                            })
                                        }
                                    >
                                        <Trash2 className="size-4" />
                                    </Button>
                                </div>
                            ))}
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => editor.add('blocks')}
                            >
                                Добавить блок
                            </Button>
                        </fieldset>
                    </aside>
                    <div className="min-w-0">
                        {!editor.block ? (
                            <p>Добавьте блок для настройки агрегата.</p>
                        ) : (
                            <BlockTabs editor={editor} className="min-h-svh" />
                        )}
                    </div>
                </div>
            </div>
            <Dialog
                open={deletingBlock !== null}
                onOpenChange={(open) => !open && setDeletingBlock(null)}
            >
                <DialogContent>
                    <DialogTitle>Удаление блока</DialogTitle>
                    <DialogDescription>
                        Удалить блок {deletingBlock?.name}?
                        {deletingBlock && (
                            <RemovalDescription
                                collection="blocks"
                                editor={editor}
                                id={deletingBlock.id}
                            />
                        )}
                    </DialogDescription>
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={() => setDeletingBlock(null)}>
                            Отмена удаления
                        </Button>
                        <Button
                            onClick={() => {
                                if (deletingBlock) editor.remove('blocks', deletingBlock.id)
                                setDeletingBlock(null)
                            }}
                        >
                            Удалить
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
            <Dialog
                open={blocker.state === 'blocked'}
                onOpenChange={(open) => {
                    if (!open && !editor.busy && blocker.state === 'blocked') blocker.reset()
                }}
            >
                <DialogContent showCloseButton={!editor.busy}>
                    <DialogTitle>Несохранённые изменения агрегата</DialogTitle>
                    <DialogDescription>
                        {editor.busy
                            ? 'Дождитесь завершения сохранения.'
                            : 'Сохраните изменения перед переходом или уйдите без сохранения.'}
                    </DialogDescription>
                    {editor.error && (
                        <p role="alert" className="text-destructive text-sm">
                            {editor.error}
                        </p>
                    )}
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button
                            variant="outline"
                            disabled={editor.busy}
                            onClick={() => {
                                if (blocker.state === 'blocked') blocker.reset()
                            }}
                        >
                            Остаться
                        </Button>
                        <Button
                            variant="outline"
                            disabled={editor.busy}
                            onClick={() => editor.discardAndLeave(blocker)}
                        >
                            Уйти без сохранения
                        </Button>
                        <Button
                            disabled={!editor.canSave}
                            onClick={() => void editor.saveAndLeave(blocker)}
                        >
                            Сохранить и уйти
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
