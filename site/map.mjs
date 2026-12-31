export const base = '/Local-Inference-Manager/'
export const repo = 'carmelosammarco/Local-Inference-Manager'
export const github = 'https://github.com/' + repo
export const sections = {
  'Getting started': {
    installation: 'Installation',
    updates: 'Updates & recovery',
    'model-library': 'Model library',
    communication: 'Communication',
    performance: 'Memory & performance',
  },
  'Engine guides': Object.fromEntries(
    ['Colibri', 'llama.cpp', 'oMLX', 'Splash', 'EXO', 'Ollama', 'LM Studio', 'Unsloth', 'Strata'].map(
      (name) => [
        'engines/' + name.toLowerCase().replace(/[. ]/g, '-'),
        { Colibri: 'Colibrì', Unsloth: 'Unsloth Studio' }[name] || name,
      ],
    ),
  ),
  'Distributed inference': { 'distributed-inference': 'EXO & llama.cpp RPC', worker: 'LIM Worker' },
  'In depth': {
    'engine-capabilities': 'Engine capabilities',
    'cache-explained': 'Understanding cache reuse',
    'tuning': 'Tune for this Mac',
    'diagnostics': 'Diagnose a slow request',
    'architecture': 'How LIM handles a turn',
    'engine-integration': 'Engine integration checklist',
    'privacy': 'Local data and network access',
  },
  Reference: {
    troubleshooting: 'Troubleshooting',
    plugin: 'Plugin manual',
    verification: 'Verification',
    build: 'Build from source',
    changes: 'Release notes',
    licenses: 'Licenses',
    notices: 'Plugin notices',
    distribution: 'Worker distribution',
  },
}
export const files = Object.fromEntries(
  Object.keys(Object.assign({}, ...Object.values(sections))).map((id) => [
    id,
    {
      plugin: 'plugin/README.md',
      worker: 'worker/README.md',
      changes: 'CHANGELOG.md',
      notices: 'plugin/THIRD-PARTY-NOTICES.md',
      distribution: 'plugin/WORKER-AUDIT.md',
    }[id] ||
      'docs/' +
        id
          .replace('engines/', '')
          .toUpperCase()
          .replace(/^/, id.startsWith('engines/') ? 'engines/' : '') +
        '.md',
  ]),
)
