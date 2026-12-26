"""Read metadata only. Never import code from a model directory."""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, sys.argv[1])
from family_registry import resolve_model, default_model_id

def efforts(model, folder, features):
    # Probe the local renderer without loading weights or running inference.
    try:
        import openai_server as gateway
        gateway.ARCH = model.descriptor.id
        gateway.CHAT_FLAVOR = gateway.detect_chat_flavor(gateway.ARCH, str(folder))
        features['thinkingSupport'] = bool(gateway.template_thinks())
        if not features['thinkingSupport']:
            return []
        messages = [{'role':'user','content':'OK'}]
        out = {}
        for level in ('none','high','minimal','low','medium','xhigh'):
            try:
                rendered = gateway.render_chat_for_arch(messages, level != 'none', level)
                out.setdefault(rendered,level)
            except Exception:
                continue
        # A template that explicitly opens the assistant text part can be stopped
        # at its native message boundary in tool-free, non-thinking chat.
        try:
            prefix = '<|message_model|><|content_text|>'
            probe = gateway.render_chat_for_arch(messages + [
                {'role':'assistant','content':'TEST_BOUNDARY'},
                {'role':'user','content':'OK'}], False, 'none')
            if (probe.endswith(prefix) and prefix+'TEST_BOUNDARY<|end_message|><|content_model_end_sampling|>' in probe
                    and hasattr(gateway,'stop_policy') and
                    gateway.stop_policy({'stop':['<|end_message|>'],'x_colibri_ignore_leading_stop':True},True)[1]):
                features['textBoundary'] = True
                # Only launch the private adapter for an audited protocol pair.
                import runpy
                shim = runpy.run_path(str(Path(__file__).with_name('boundary.py')))
                binary = Path(sys.argv[1]) / model.descriptor.engine_artifact
                if (not os.getenv('COLI_ENGINE')
                        and shim['digest'](gateway.__file__) == shim['GATEWAY']
                        and shim['digest'](binary) in shim['ENGINES']):
                    features['stopAdapter'] = True
        except (Exception,SystemExit):
            pass
        if len(out)<2:
            return []
        return [v for v in ('none','minimal','low','medium','high','xhigh') if v in out.values()]
    except (Exception,SystemExit):
        return []

def linked(folder):
    info=folder/'gguf.json'
    if not info.is_file():
        return None
    d=json.loads(info.read_text())
    if d.get('mode')!='link' or d.get('parts')!=1:
        return None
    source=Path(d.get('gguf',''))
    if not source.is_absolute() or source.suffix.lower()!='.gguf' or source.is_symlink() or not source.is_file() or source.stat().st_size!=d.get('size'):
        raise ValueError('GGUF file linked missing or modified')
    return source

def candidate(folder):
    if any((folder/f).exists() for f in ('config.json','.colibri-download.json','gguf.json')):
        return
    files=[f for f in folder.glob('*.gguf') if not f.name.startswith(('mmproj','mtp-'))]
    if len(files)!=1 or '-of-' in files[0].name or files[0].is_symlink() or not files[0].is_file():
        return
    with files[0].open('rb') as f:
        if f.read(4)!=b'GGUF':return
    return files[0]

# Keep only capabilities in the host process. Revalidate on every change of file identity.
def mtp_info(folder, source, pending=False):
    import hashlib
    try:
        if not source:
            head=folder/'model-mtp.safetensors'
            if not head.is_file() or head.is_symlink():
                return dict(kind='none')
            with head.open('rb') as f:
                size=int.from_bytes(f.read(8),'little')
                if not 0<size<=8*1024*1024:
                    return dict(kind='invalid')
                index=json.loads(f.read(size))
                keys=['mtp.fc.weight','mtp.norm.weight','mtp.pre_fc_norm_embedding.weight','mtp.pre_fc_norm_hidden.weight']
                valid=all(k in index for k in keys) and any(k.startswith('mtp.layers.0.') for k in index)
                return dict(kind='container' if valid else 'invalid',file=head.name)
        from tools.gguf_import import GGUFReader, mtp_head_ok, mtp_candidates
        info=folder/'gguf.json'
        meta={} if pending else json.loads(info.read_text())
        linked_head=Path(meta['mtp']) if meta.get('mtp') else None
        nearby=[x for x in mtp_candidates(source) if x.parent in (source.parent,source.parent/'MTP') and not x.is_symlink() and x.is_file()][:16]
        files=[source,info,*nearby]+([linked_head] if linked_head else [])
        def stamp(p):
            if not p.is_file():return [str(p)]
            st=p.stat()
            return [str(p),st.st_dev,st.st_ino,st.st_size,st.st_mtime_ns,st.st_ctime_ns]
        sig=hashlib.sha256(json.dumps([stamp(p) for p in files]).encode()).hexdigest()
        cached=json.loads(os.getenv('DSH_COLIBRI_PROBE','{}')).get(sig)
        if cached:return cached
        reader=GGUFReader(str(source))
        try:
            h=reader.metadata
            arch=h.get('general.architecture','')
            if arch not in ('qwen35','qwen35moe'):return dict(kind='unknown',sig=sig)
            layers=int(h[arch+'.block_count'])-int(h.get(arch+'.nextn_predict_layers',0))
            names={t['name'] for t in reader.tensors}
            base='blk.'+str(layers)+'.nextn.'
            if base+'eh_proj.weight' in names:
                valid=all(base+k+'.weight' in names for k in ('enorm','hnorm','shared_head_norm'))
                return dict(kind='embedded' if valid else 'invalid',extra=bool(nearby),sig=sig)
            if linked_head:
                if not linked_head.is_absolute() or not linked_head.is_file() or linked_head.is_symlink() or mtp_head_ok(linked_head,h,layers):
                    return dict(kind='invalid',linked=True,sig=sig)
                return dict(kind='external',file=linked_head.name,sig=sig)
            for x in nearby:
                if not mtp_head_ok(x,h,layers):
                    return dict(kind='candidate' if pending else 'unlinked',file=x.name,sig=sig)
            return dict(kind='invalid' if nearby else 'none',sig=sig)
        finally:
            reader.close()
    except Exception:
        return dict(kind='unknown')

def inspect(folder):
    manifest = folder / '.colibri-download.json'
    meta = json.loads(manifest.read_text()) if manifest.exists() else {}
    if manifest.exists() and meta.get('complete') is not True:
        raise ValueError('Incomplete download')
    if any(p.suffix in ('.part','.incomplete','.partial') for p in folder.iterdir()):
        raise ValueError('Download in progress')
    for index in folder.glob('*.safetensors.index.json'):
        for name in set(json.loads(index.read_text()).get('weight_map',{}).values()):
            if Path(name).name != name or not (folder/name).is_file():
                raise ValueError('Missing parts of the model')
    for item in meta.get('files', []):
        name = Path(item['path'])
        if name.is_absolute() or '..' in name.parts:
            raise ValueError('Invalid route')
        if name.suffix in ('.safetensors', '.gguf', '.bin'):
            if (folder / name).stat().st_size != item.get('size'):
                raise ValueError('Incomplete weights')
    source=linked(folder)
    if not source and not any(p.stat().st_size for p in folder.iterdir() if p.suffix in ('.safetensors','.gguf','.bin')):
        raise ValueError('Missing weights')
    model = resolve_model(str(folder))
    if not model.descriptor.has_gateway_adapter:
        raise ValueError('API not supported')
    if model.descriptor.id=='qwen38' and not source and (folder/'config.json').is_file() and not os.getenv('COLI_ENGINE'):
        quant=json.loads((folder/'config.json').read_text()).get('quantization') or {}
        if isinstance(quant,dict) and quant.get('mode')=='affine' and quant.get('bits')==4 and not any(folder.glob('*.gguf')):
            raise ValueError('MLX 4-bit affine · for this Colibrì engine use compatible GGUF or official FP8')
    if not (folder / model.descriptor.tokenizer_file).is_file():
        raise ValueError('Missing tokenizer')
    desc=model.descriptor
    if getattr(desc,'modality','text') in ('image','decision'):
        raise ValueError('Model not intended for chat')
    artifact=getattr(desc,'engine_artifact',None)
    if artifact and not os.getenv('COLI_ENGINE'):
        base=Path(sys.argv[1])
        if not any(os.access(p,os.X_OK) for p in (base/artifact,base.parent/'libexec'/'colibri'/artifact)):
            raise ValueError('Missing engine · '+artifact)
    limits = getattr(model.descriptor, 'limits', None)
    size=sum(p.stat().st_size for p in folder.iterdir() if p.suffix in ('.bin','.gguf','.safetensors'))
    weight = next((p.name for p in folder.glob('*.gguf') if not p.name.startswith('mmproj')), None)
    if source and source.parent!=folder.resolve():
        size+=source.stat().st_size
        weight=source.name
    kind = getattr(model, 'model_type', '')
    dense = kind in ('qwen3_5_text','qwen3_5','qwen3','qwen2','llama','gemma','gemma2','gemma3_text') and not any(
        getattr(model,'family_config',{}).get(k) for k in ('n_routed_experts','num_experts','num_local_experts'))
    features = {}
    if source:
        features['ggufSource']=str(source)
        weight=source.name
    if artifact=='qwen36':
        features['mtp']=mtp_info(folder,source)
        if features['mtp'].get('linked'):
            raise ValueError('Connected MTP head absent or incompatible. Restore the original file.')
    if artifact=='qwen36' and not os.getenv('COLI_ENGINE') and sys.platform=='darwin':
        # Detect the CPU build without inferring GPU activity from the chip name.
        try:
            import mmap
            with (base/artifact).open('rb') as f, mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as binary:
                if binary.find(b'[qwen36-metal] graph ready on')>=0:
                    features['metalBuild']=True
                elif binary.find(b'COLI_PREFIX_STORE')>=0 and binary.find(b'[qwen36-metal]')<0:
                    features['metalBuild']=False
        except (ValueError,OSError):pass
    levels = efforts(model, folder, features)
    return dict(**features,dense=dense,id=default_model_id(model),weight=weight,bytes=size,arch=getattr(desc,'id',None),family=(kind+' · denso') if dense else getattr(desc,'display_name',None),defaultCtx=getattr(limits,'default_context',None),efforts=levels,
                maxCtx=getattr(limits, 'max_context', None),
                maxSlots=getattr(limits, 'max_kv_slots', None),
                label=meta.get('repo',folder.name).split('/')[-1])

if len(sys.argv)>3:
    from resource_plan import build_plan
    plan = build_plan(sys.argv[2], ram_gb=int(sys.argv[3]), context=int(sys.argv[4]), gpu_indices=[])
    ram = plan['tiers']['ram']
    print(json.dumps(dict(context=int(sys.argv[4]), budget=ram['budget_bytes']/1e9,
                          cache=ram['warm_expert_bytes']/1e9,slots=ram['cache_slots_per_layer'],
                          fits=(ram.get('dense_bytes',0)+ram.get('runtime_bytes',0)<=ram['budget_bytes']))))
    sys.exit()

root = Path(sys.argv[2])
items = []
pending=[]
for folder in sorted(root.iterdir()):
    if folder.name.startswith('.') or folder.is_symlink() or not folder.is_dir():
        continue
    if os.getenv('LIM_SHARED_CATALOG')=='1' and (folder/'config.json').is_file() and not any((folder/f).exists() for f in ('.colibri-download.json','gguf.json')):
        try:
            cfg=json.loads((folder/'config.json').read_text())
            if (cfg.get('quantization') or {}).get('mode','affine')=='affine' and cfg.get('quantization') and list(folder.glob('*.safetensors')):
                continue
        except (ValueError,OSError,AttributeError): pass
    if not any((folder / f).is_file() for f in ('config.json','.colibri-download.json')):
        try:
            src=candidate(folder)
            if src:pending.append(dict(path=str(folder),label=folder.name,ggufFile=str(src),mtp=mtp_info(folder,src,True),error='GGUF da preparare'))
        except OSError:pass
        continue
    try:
        info = inspect(folder)
    except (Exception, SystemExit) as exc:
        info = {'error': str(exc)[:180] or 'Unrecognized format'}
    items.append(dict(path=str(folder), **info))
sources={i.get('ggufSource') for i in items}
print(json.dumps(items+[i for i in pending if os.path.realpath(i['ggufFile']) not in sources]))
