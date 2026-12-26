"""Use the selected build's model checker, including for renamed targets."""
import contextlib
import json
import re
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))
from install import local, hub, upstream, models, families
from safetensors import safe_open, SafetensorError


def verify_files(source, target):
    files = upstream.draft_files(source, target)
    for name, file in files.items():
        if name.endswith('.safetensors'):
            with safe_open(str(file), framework="numpy") as weights:
                if not weights.keys():
                    raise ValueError("Empty DFlash2 checkpoint")


    return sum(file.stat().st_size for name, file in files.items() if name.endswith(".safetensors"))

def inspect(path, drafts, download):
    with tempfile.TemporaryDirectory() as work:
        _, target = local._inspect(Path(path), None, True, Path(work))
        family = target.family
        repo = family.draft_repo
        facts = options[family.name]
        result = dict(family=family.name, repo=repo, ready=False,
                      experts="--expert-memory" not in facts['unusable'],
                      thinking="--reasoning-effort" not in facts['unusable'],
                      native=native, kv=facts['kv_formats'], cap=facts['context_tokens'])
        if download and (repo != download or not re.fullmatch(r"incoai/[A-Za-z0-9._-]+", repo)):
            raise ValueError("The model family changed. Refresh the catalog.")
        for candidate in [*drafts, None]:
            try:
                source = local._draft(family, candidate)
                draft_bytes = verify_files(source, target)
                return dict(result, ready=True, draft=candidate, draftBytes=draft_bytes)
            except (models.ModelError, OSError, ValueError, SafetensorError):
                continue
        if download:
            source = hub.Repository.resolve(repo)
            upstream.draft_files(source, target)
            verify_files(local._draft(family, None), target)
            result['ready'] = True
        return result


def native_kv():
    import ast
    try:
        tree = ast.parse(Path("server/serve_options.py").read_text())
        for call in ast.walk(tree):
            if isinstance(call, ast.Call) and call.args and getattr(call.args[0], 'value', None) == '--kv-format':
                return next(x.value.value for x in ast.walk(call) if isinstance(x, ast.keyword)
                            and x.arg == 'default' and isinstance(x.value, ast.Constant))
    except (OSError, SyntaxError, StopIteration, UnicodeError):
        pass
    return None

native = native_kv()
request = json.load(sys.stdin)
options = families.option_report(json.loads(models.run_engine(["families"], "family report")))
output = []
for path in request['paths']:
    with contextlib.redirect_stdout(sys.stderr):
        try:
            output.append(inspect(path, request['drafts'], request.get('download')))
        except models.ModelError as error:
            if request.get('download'):
                raise
            output.append(dict(issue=str(error)[:180]))
json.dump(output, sys.stdout)
