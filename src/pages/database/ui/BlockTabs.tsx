import {Tabs, SectionTabsList, SectionTabsTrigger, TabsContent} from '@/shared/ui/tabs'

import type {AggregateEditorState} from '../hooks/useAggregateEditor'
import {BlockDefects} from './defects/BlockDefects'
import {BlockFulcrums} from './fulcrums/BlockFulcrums'
import {BlockGeneral} from './general/BlockGeneral'
import {BlockShafts} from './shafts/BlockShafts'
import {BlockTransmissions} from './transmissions/BlockTransmissions'

export function BlockTabs({editor, className}: {editor: AggregateEditorState; className?: string}) {
    if (!editor.block) return null
    return (
        <Tabs
            value={editor.tab}
            onValueChange={editor.setTab}
            activationMode="manual"
            className={className}
        >
            <SectionTabsList className="sticky top-0 z-20 mb-2">
                {editor.tabs.map((tab) => (
                    <SectionTabsTrigger key={tab.id} value={tab.id} disabled={editor.busy}>
                        {tab.label}
                    </SectionTabsTrigger>
                ))}
            </SectionTabsList>
            <fieldset disabled={editor.busy} className="min-w-0">
                <TabsContent forceMount hidden={editor.tab !== 'general'} value="general">
                    <BlockGeneral editor={editor} />
                </TabsContent>
                <TabsContent forceMount hidden={editor.tab !== 'shafts'} value="shafts">
                    <BlockShafts editor={editor} />
                </TabsContent>
                <TabsContent
                    forceMount
                    hidden={editor.tab !== 'transmissions'}
                    value="transmissions"
                >
                    <BlockTransmissions editor={editor} />
                </TabsContent>
                <TabsContent forceMount hidden={editor.tab !== 'fulcrums'} value="fulcrums">
                    <BlockFulcrums editor={editor} />
                </TabsContent>
                <TabsContent forceMount hidden={editor.tab !== 'defects'} value="defects">
                    <BlockDefects editor={editor} />
                </TabsContent>
            </fieldset>
        </Tabs>
    )
}
