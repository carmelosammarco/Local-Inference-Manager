"""Offline regression checks for the private gateway adapter."""
import runpy
from pathlib import Path
from types import SimpleNamespace
import unittest

shim = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'boundary.py'))
MARK = shim['MARK']


class Boundary(unittest.TestCase):
    def setUp(self):
        class Engine:
            def _write_frame(self, rid, data, frame):
                return data

        class StopFilter:
            def stopped(self):
                return bool(self.matched)

        class APIHandler:
            def chat_completion(self, body, rid):
                stop = StopFilter()
                stop.matched = self.marker
                stop.stopped()
                return self.engine._write_frame(rid, b'STOP 42\n', 'STOP')

        shim['install'](SimpleNamespace(Engine=Engine, StopFilter=StopFilter, APIHandler=APIHandler))
        self.h = APIHandler()
        self.h.engine = Engine()
        self.h.engine._dsh_boundary = True
        self.h.headers = {'x-colibri-boundary': '1'}
        self.h.marker = MARK
        self.body = dict(stop=[MARK], enable_thinking=False, reasoning_effort='none')

    def test_scoped(self):
        self.assertEqual(self.h.chat_completion(self.body, '42'), b'CANCEL 42\n')
        self.assertEqual(self.h.engine._write_frame('42', b'STOP 42\n', 'STOP'), b'STOP 42\n')
        self.h.headers = {}
        self.assertEqual(self.h.chat_completion(self.body, '42'), b'STOP 42\n')

    def test_exclusions(self):
        for patch in [dict(tools=[{}]), dict(functions=[{}]), dict(stop=['x']),
                      dict(enable_thinking=True), dict(reasoning_effort='high'),
                      dict(response_format={'type': 'json_object'})]:
            self.assertEqual(self.h.chat_completion({**self.body, **patch}, '42'), b'STOP 42\n')
        self.assertEqual(self.h.chat_completion(self.body, 'other'), b'STOP 42\n')
        self.h.marker = None
        self.assertEqual(self.h.chat_completion(self.body, '42'), b'STOP 42\n')

    def test_unknown_engine(self):
        del self.h.engine._dsh_boundary
        self.h.engine.process = SimpleNamespace(args=[__file__])
        self.assertEqual(self.h.chat_completion(self.body, '42'), b'STOP 42\n')


if __name__ == '__main__':
    unittest.main()
