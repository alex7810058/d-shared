import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {createInterface} from 'node:readline'
import {pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'

const root = process.env.STD510_TEST_API_ROOT
const password = process.env.STD510_TEST_PG_PASSWORD
if (!root || !password) throw Error('STD510 test configuration missing')
const require = createRequire(`${root}/package.json`)
const {Client} = require('pg')
const config = {
    host: '127.0.0.1',
    port: Number(process.env.STD510_TEST_PG_PORT),
    user: 'postgres',
    password,
}
const dbName = `std510_frontend_${process.pid}`
const admin = new Client({...config, database: 'postgres'})
await admin.connect()
await admin.query(`CREATE DATABASE ${dbName}`)
const db = new Client({...config, database: dbName})
await db.connect()
const migrations = [
    '20261012_dies_unit_acoustic_tables.sql',
    '20261104_fulcrum_source_point_provenance.sql',
    '20261119_zzz_dies_saved_measurement_27.sql',
    '20261124_zz_dies_falcon_archive_spectrum_rebase.sql',
    '20261125_dies_analyzer_source_identity.sql',
    '20261125_zz_dies_aggregate_unitid_unique.sql',
    '20261125_zzz_dies_diagnostic_saved_acoustic_id.sql',
    '20261202_portable_interactive_source_import.sql',
    '20261203_std510_legacy_unpack.sql',
]
await db.query(`CREATE TABLE public.unit (id integer PRIMARY KEY, unitid text, deleted_at timestamptz, blocks jsonb, shafts jsonb, fulcrums jsonb);
 CREATE TABLE public.measurement_samples (uid integer, ts timestamptz, measurement_id bigint, acs_type smallint)`)
for (const name of migrations) await db.query(await readFile(`${root}/migrations/${name}`, 'utf8'))
await db.query(`INSERT INTO public.unit VALUES
 (101,'UNIT A',NULL,'[{"id":"a"}]','[]','[{"id":"a3","block":"a","number":3}]'),
 (102,'REPAIRED',NULL,'[{"id":"b"}]','[]','[{"id":"b7","block":"b","number":7}]')`)
await db.query(`CREATE TABLE public.unit_placement (id bigint PRIMARY KEY,name text);
 ALTER TABLE public.unit ADD COLUMN name text, ADD COLUMN placement_id bigint;`)
const pages = JSON.parse(
    gunzipSync(await readFile(`${root}/tests/fixtures/std510-interactive-pages.json.gz`)),
)
const source = JSON.parse(
    Buffer.concat(pages.map((item) => Buffer.from(item.page.dataBase64, 'base64'))),
)
const archiveSeed = await db.query(
    `INSERT INTO public.dies_saved_measurement (
    unit_id, device_type_code, point_no, direction_code, function_type_code, measurement_mode_code,
    units_code, upper_frequency_hz, sample_size, measurement_time, enabled, packed_data)
    VALUES ('REPAIRED',22,7,4,2,1,1,800,2,$1::timestamp,true,$2::bytea) RETURNING measurement_id`,
    [source.measurements[0].deviceCivilTime, Buffer.alloc(8)],
)
const archivedId = archiveSeed.rows[0].measurement_id
const {processPortableLegacyUnpack, createLegacyUnpackArchive} = await import(
    pathToFileURL(`${root}/dist/api/hub/portableLegacyUnpackStore.js`)
)
const {DiaesAcousticRead} = await import(
    pathToFileURL(`${root}/dist/api/diaes/diaesAcousticRead.js`)
)
const readHub = async (deviceType, _hub, sha, page) => {
    if (sha !== pages[0].snapshotSha256) throw Error('Wrong snapshot')
    return {
        deviceType,
        isSuccess: true,
        writePerformed: false,
        persistRequested: false,
        deviceReport: pages[page],
    }
}
const archive = createLegacyUnpackArchive({createDedicatedClient: () => db})
const execute = (args) =>
    processPortableLegacyUnpack(db, args, 471, readHub, archive, async () => true)
let lastMutation
let chain = Promise.resolve()
process.stdout.write(JSON.stringify({ready: true, snapshot: pages[0].snapshotSha256}) + '\n')
createInterface({input: process.stdin}).on('line', (line) => {
    chain = chain.then(async () => {
        const {id, action, data} = JSON.parse(line)
        try {
            let result
            if (action === 'legacy') {
                if (data.action !== 'view') lastMutation = data
                result = await execute(data)
            } else if (action === 'hasPriorArchive') {
                result =
                    (
                        await db.query(
                            'SELECT 1 FROM public.dies_saved_measurement WHERE measurement_id=$1',
                            [archivedId],
                        )
                    ).rowCount > 0
            } else if (action === 'audit') {
                const before = Number(
                    (await db.query('SELECT count(*) FROM public.dies_saved_measurement')).rows[0]
                        .count,
                )
                const replay = await execute(lastMutation)
                const after = Number(
                    (await db.query('SELECT count(*) FROM public.dies_saved_measurement')).rows[0]
                        .count,
                )
                const archive = new DiaesAcousticRead({getClient: async () => db})
                const rows = await archive.getRecords({
                    uid: 102,
                    source: 'savedMeasurements',
                    ts: `${source.measurements[0].deviceCivilTime}Z`,
                })
                const original = source.correctionCandidates.find(
                    (row) => row.sourceKey === rows.records[0]?.sourceKey,
                )
                result = {
                    before,
                    after,
                    replayStatus: replay.status,
                    archive: rows.records.map((row) => ({
                        pointNo: row.pointNo,
                        direction: row.direction,
                        sourcePointNo: row.sourcePointNo,
                        sourceUnitId: row.sourceUnitId,
                        sourceKey: row.sourceKey,
                        payloadSha256: row.payloadSha256,
                    })),
                    original: original && {
                        sourceKey: original.sourceKey,
                        pointNo: original.pointNo,
                        sourceAggregate: original.sourceAggregate,
                        directionCode: original.directionCode,
                        payloadSha256: original.payloadSha256,
                    },
                }
            } else if (action === 'shutdown') {
                await db.end()
                await admin.query(`DROP DATABASE ${dbName}`)
                await admin.end()
                process.stdout.write(JSON.stringify({id, result: true}) + '\n')
                process.exit(0)
            } else throw Error('Unknown action')
            process.stdout.write(JSON.stringify({id, result}) + '\n')
        } catch (error) {
            process.stdout.write(JSON.stringify({id, error: error.message}) + '\n')
        }
    })
})
