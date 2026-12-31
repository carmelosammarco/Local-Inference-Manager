import { updater } from './updates.js'
import { provision } from './drivers/providers.js'
import { budgets } from './context.js'
import { route, timeout, syncImported, syncModels, alignContext } from './performance.js'
import { Manager } from './manager.js'
import { Engine } from './engine.js'
import { bind } from './mode.js'
import { exportReply } from './reply.js'
export const inject = ['connection']
const allowed = [
  'save',
  'load',
  'sync',
  'apply',
  'start',
  'stop',
  'restart',
  'refresh',
  'rollback',
  'force',
  'benchmark',
  'kvTest',
  'compareExperts',
  'compareMtp',
  'tune',
  'buildMetal',
  'removeMetal',
  'checkMetal',
  'importGGUF',
  'optimize',
  'plan',
]
export function apply(ctx) {
  const engine = new Engine()
  let busy = true
  const manager = new Manager(
    engine,
    () => bridge,
    () => busy,
  )
  const updateBusy=()=>!!(busy||manager.busy||manager.inflight||manager.closing||manager.agentBusy?.()||
    manager.rpc?.lease||engine.pending||engine.control||engine.forwarding||engine.receiving)
  const updates=updater({busy:updateBusy})
  let mode, workspace, registered, syncResult, providerInfo
  manager.history = async (session) => {
    if (!workspace) return
    const file = await workspace.sessionPersistence.open(session.id, 'read')
    try {
      for (let end = session.seq; end > 0; ) {
        const start = Math.max(0, end - 128)
        const { events } = await file.read(start, end - start, {})
        for (const event of [...events].reverse()) {
          if (event.type !== 'request/header' && event.type !== 'request/context') continue
          const key = manager.key(event.data?.header?.config?.provider ?? event.data?.provider)
          if (key) return key
        }
        end = start
      }
    } finally {
      await file[Symbol.asyncDispose]?.()
    }
  }
  // Keep summary and title services optional so a missing service cannot disable the preset.
  let summaryServices
  ctx.inject(['llm', 'tokenMeter'], (child) => {
    summaryServices = child
    child.effect(() => () => {
      if (summaryServices === child) summaryServices = undefined
    })
  })
  let titleServices
  ctx.inject(['sessionTitle', 'agents'], (child) => {
    titleServices = child
    child.effect(() => () => {
      if (titleServices === child) titleServices = null
    })
  })
  ctx.inject(['agentPresets', 'tools'], (child) => {
    const connected = bind(
      child,
      engine,
      () => [
        ...budgets(engine, readProvider(true)).map((x) => ({
          ...x,
          provider: providerInfo?.provider || 'colibri-local',
        })),
        ...manager.limits(),
      ],
      (id) => !busy && readProvider(true)?.list?.some((m) => m.id === id),
      () => titleServices,
      () => summaryServices,
    )
    mode = connected
    child.effect(() => () => {
      if (mode === connected) mode = null
    })
  })
  ctx.inject(['sessions', 'sessionPersistence', 'fs', 'sandboxPolicy'], (child) => {
    workspace = child
    child.effect(() => () => {
      if (workspace === child) workspace = null
    })
  })
  let bridge,
    checked = 0,
    idleMs
  ctx.inject?.(['llm', 'settings'], (child) => {
    bridge = child
    manager.refreshRoutes()
    checked = 0
    child.effect(() => () => {
      if (bridge === child) {
        bridge = null
        providerInfo = null
        registered = null
        idleMs = undefined
      }
    })
  })
  function readProvider(force = false) {
    if (bridge && (force || Date.now() - checked > 12000)) {
      checked = Date.now()
      try {
        const info = route(bridge)
        idleMs = info?.ms
        registered = info?.list
        providerInfo = info
      } catch {
        providerInfo = null
        registered = null
        idleMs = undefined
      }
    }
    return providerInfo
  }
  function snapshot() {
    readProvider()
    return {
      ...engine.view(),
      busy,
      idleMs,
      registered,
      modelRevision: providerInfo?.revision,
      limits: budgets(engine, providerInfo),
      syncResult,
      mode: mode || null,
    }
  }
  function perform(op, body) {
    busy = true
    if (op === 'importGGUF') syncResult = undefined
    engine
      .dispatch(op === 'sync' ? 'refresh' : op, body)
      .then(async (result) => {
        if (op === 'importGGUF') {
          syncResult = manager.cfg.linkPrefs?.colibri?.link===false||manager.cfg.linkPrefs?.colibri?.sync===false
            ? 'Import completed. Automatic syncing disabled.'
            : await syncImported(bridge, engine, result)
          checked = 0
          return
        }
        if (['refresh', 'sync'].includes(op)) checked = 0
        if (op !== 'sync' && (manager.cfg.linkPrefs?.colibri?.link===false||manager.cfg.linkPrefs?.colibri?.sync===false||manager.active!=='colibri' || !['save', 'apply', 'init', 'refresh'].includes(op))) return
        if (!engine.server) return
        try {
          if (!bridge) throw Error('Settings not available. Use Fetch available models.')
          if(op!=='sync'){
            await manager.sync('colibri')
            syncResult='Synchronized catalog.'
            return
          }
          const count = await syncModels(bridge, engine)
          if (op === 'sync') await provision(bridge, 'colibri-local')
          syncResult = count ? 'Added ' + count + ' Harness models.' : 'Catalog already synchronized.'
          checked = 0
        } catch (e) {
          syncResult = e.message
        }
      })
      .catch(() => {})
      .finally(() => {
        busy = false
      })
  }
  ctx.effect(() =>
    ctx.connection.fetch.register({
      path: '/api/colibri-engine-manager',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      async fetch(req) {
        const send = (data, status = 200) =>
          Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
        if (
          req.headers.get('x-colibri-panel') !== '1' ||
          ['cross-site', 'same-site'].includes(req.headers.get('sec-fetch-site'))
        )
          return send({}, 403)
        if (req.method === 'POST') {
          const data = await req.json().catch(() => null)
          if (data?.op === 'updates') {
            try { return send(await updates.act(data.action,data.value)) }
            catch(e){ return send({error:e.code?'Check access to the LIM update folder.':e.message},409) }
          }
          if (data?.op === 'lim') {
            try {
              const reply=await manager.panelCommand(data)
              if(reply?.rows && !data.progressOnly){
                if(!data.light)updates.confirmReady()
                return send({...reply,updates:data.light?updates.badge():{...updates.status(),locked:updateBusy()}})
              }
              return send(reply)
            } catch (err) {
              return send({ error: err.message.slice(0, 320) }, 400)
            }
          }
          if (manager.busy || manager.inflight) return send({ error: 'Change or request in progress.' }, 409)
          if (data?.op === 'refresh' && manager.active !== 'colibri') {
            try {
              await manager.exclusive(() => manager.scan('colibri'))
              return send(snapshot())
            } catch (e) {
              return send({ error: e.message }, 400)
            }
          }
          if (
            manager.active !== 'colibri' &&
            [
              'apply',
              'start',
              'restart',
              'load',
              'force',
              'benchmark',
              'compareExperts',
              'compareMtp',
              'optimize',
              'tune',
              'kvTest',
              'refresh',
              'stop',
              'sync',
            ].includes(data?.op)
          )
            return send({ error: 'Start Colibrì first from the overview.' }, 409)
          if (data?.op === 'settingsFile') {
            if (busy || engine.pending || engine.control || engine.forwarding || engine.receiving)
              return send({ error: 'Engine busy.' }, 409)
            busy = true
            try {
              return send(await engine.dispatch('settingsFile', data))
            } catch (e) {
              return send({ error: e.message }, 400)
            } finally {
              busy = false
            }
          }
          if (['destination', 'export'].includes(data?.op)) {
            if (!workspace) return send({ error: 'Harness file service not available.' }, 503)
            try {
              return send(await exportReply(workspace, data, req.signal))
            } catch (e) {
              return send({ error: e.message || 'Operation failed' }, 400)
            }
          }
          if (data?.op === 'cancel' && engine.control) {
            engine.control.abort()
            return send(snapshot())
          }
          if (data?.op === 'checkContext') {
            checked = 0
            return send(snapshot())
          }
          if (data?.op === 'alignContext') {
            if (busy || !bridge || engine.pending || engine.control || engine.forwarding)
              return send({ error: 'Wait for the end of the requests.' }, 409)
            busy = true
            try {
              await alignContext(bridge, engine, data)
              checked = 0
              const updated = readProvider(true)
              if (updated?.list?.find((x) => x.id === data.modelId)?.contextWindow !== data.context)
                throw Error('Modification sent. Check the value in Models before continuing.')
            } catch (e) {
              return send({ error: e.message }, 409)
            } finally {
              busy = false
            }
            return send(snapshot())
          }
          if (data?.op === 'timeout') {
            if (busy || !bridge) return send({ error: 'Settings not available' }, 409)
            busy = true
            try {
              await timeout(bridge, data.minutes, data.expected)
              checked = 0
            } catch {
              return send(
                { error: 'Timeout not updated. Check the provider and reload the panel.' },
                409,
              )
            } finally {
              busy = false
            }
            return send(snapshot())
          }
          if (data?.op === 'cancel' && engine.state === 'Loading') {
            engine.cancel = true
            return send(snapshot())
          }
          if (!allowed.includes(data?.op)) return send({}, 400)
          if (busy || engine.pending) return send({ error: 'Wait for the end of the requests in progress.' }, 409)
          perform(data.op, data)
        }
        if (req.method === 'GET' && req.headers.get('x-colibri-metrics') === '1')
          engine.monitorUntil = Date.now() + 5500
        return send(snapshot())
      },
    }),
  )
  ctx.effect(() => {
    busy = false
    if (manager.installed('colibri').issue == null) {
      busy = true
      manager
        .scan('colibri')
        .catch(() => {
          manager.message = 'Check Colibrì and the model folder.'
        })
        .finally(() => (busy = false))
    }
    updates.start()
    let checking = false,
      lastTick = 0
    const timer = setInterval(() => {
      if (manager.active !== 'colibri' || manager.busy || engine.closed || checking) return
      if (engine.control) return
      if (engine.forwarding) {
        checking = true
        engine
          .sample()
          .then((m) => {
            if (m?.active && engine.forwarding)
              engine.state =
                m.phase === 'writing' ? 'Generation' : m.phase === 'reading' ? 'Reading' : 'Processing'
          })
          .catch(() => {})
          .finally(() => {
            checking = false
          })
        return
      }
      if (busy || engine.pending) return
      const now = Date.now()
      if (
        !engine.externalServer &&
        (!engine.child ||
          (engine.child.exitCode === null &&
            !engine.child.signalCode &&
            !engine.misses &&
            !engine.metrics?.active &&
            !engine.metrics?.queued &&
            !(engine.monitorUntil > now) &&
            now - lastTick < 30000 &&
            !(engine.cfg.idle && now - engine.last >= engine.cfg.idle * 60000)))
      )
        return
      lastTick = now
      checking = true
      engine
        .dispatch('tick')
        .catch(() => {})
        .finally(() => {
          checking = false
        })
    }, 3500)
    const exit = () => {
      for (const r of Object.values(manager.runs)) {
        if (r.child?.pid) {
          try {
            process.kill(-r.child.pid, 'SIGINT')
          } catch {}
        }
      }
      void engine.close()
    }
    process.once('exit', exit)
    return async () => {
      updates.stop()
      clearInterval(timer)
      await Promise.allSettled([engine.close(), manager.close()])
      process.off('exit', exit)
    }
  })
}
