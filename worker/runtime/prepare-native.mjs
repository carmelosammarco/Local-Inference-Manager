// LIM Worker build-time changes to the verified temporary GGML source only.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function prepareNative(root) {
  function patch(file, anchor, replacement) {
    const path = join(root, 'ggml/src', file)
    const source = readFileSync(path, 'utf8')
    if (source.split(anchor).length !== 2) throw Error('Review native startup integration in ' + file)
    writeFileSync(path, source.replace(anchor, replacement))
  }
  const register = 'register_backend(ggml_backend_metal_reg());'
  patch('ggml-backend-reg.cpp', register, `// Modified by LIM Worker: explicit CPU mode avoids Metal initialization on headless Macs.
        if (std::getenv("LIM_RPC_CPU_ONLY") == nullptr) {
            ${register}
        }`)
  const init = 'auto backend = ggml_backend_dev_init(dev, nullptr);'
  patch('ggml-rpc/ggml-rpc.cpp', init, `// Modified by LIM Worker: bounded startup metadata without paths or credentials.
        fprintf(stderr, "LIM_RPC_V1 %d.%d.%d %zu %zu %s %zu %zu\\n",
                RPC_PROTO_MAJOR_VERSION, RPC_PROTO_MINOR_VERSION, RPC_PROTO_PATCH_VERSION,
                i, n_devices, ggml_backend_dev_name(dev), total / 1048576, free / 1048576);
        fflush(stderr);
        ${init}`)
}
