"""EXO can leave a completed transfer in the running tasks table."""
import runpy
from pathlib import Path
from types import SimpleNamespace as NS
import unittest

snapshot = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'drivers/exo_bridge.py'))['snapshot']

def record(name):
    return type(name, (), dict(shard_metadata=NS(model_card=NS(model_id='a')), task_status='Running'))()

class Cluster(unittest.TestCase):
    def test_saved_deployments(self):
        item=NS(spec=NS(model_id='org/test'),hold=NS(kind='Restored',message='internal'),waiting=None)
        state=NS(instances={},deployments={'old':item},downloads={},tasks={})
        node=NS(node_id='mac', worker=None, api=NS(paused=False), master=True,
                event_router=NS(session_id=NS(master_node_id='mac')), _cluster_state=lambda:state,
                membership=NS(view=lambda:NS(self_state='Alive',quorum='Majority',reachable=1,last_known=1,members=[])))
        self.assertEqual(snapshot(node)['deployments'],[dict(id='old',model='org/test',hold='Restored',waiting=None)])
        item.hold=None
        item.waiting=NS(kind='DeviceAway')
        self.assertEqual(snapshot(node)['deployments'][0]['waiting'],'DeviceAway')
        state.deployments.clear()
        self.assertFalse(snapshot(node)['deployments'])

    def test_completed_and_concurrent(self):
        state = NS(instances={}, downloads={'mac':[record('DownloadCompleted')]},
                   tasks={1:record('DownloadModel')})
        node = NS(node_id='mac', worker=None, api=NS(paused=False), master=True,
                  event_router=NS(session_id=NS(master_node_id='mac')), _cluster_state=lambda:state,
                  membership=NS(view=lambda:NS(self_state='Alive', quorum='Majority', reachable=1, last_known=1, members=[])))
        self.assertEqual(snapshot(node)['active'], 0)
        state.tasks[2] = record('TextGeneration')
        self.assertEqual(snapshot(node)['active'], 1)
        state.downloads['peer'] = [record('DownloadOngoing')]
        self.assertEqual(snapshot(node)['active'], 2)
        state.downloads.clear()
        self.assertEqual(snapshot(node)['completed'], [])
        self.assertEqual(snapshot(node)['active'], 2)

if __name__ == '__main__':
    unittest.main()

class Switch(unittest.TestCase):
    def test_validate_snapshot_at_delete(self):
        import json
        from urllib.parse import quote
        check = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'drivers/exo_bridge.py'))['matches_switch']
        old = dict(id='old', hold='Restored', model='org/name', waiting=None)
        state = dict(primary=True, stable=True, active=0, me='a', leader='a', instances=[],
                     deployments=[old], nodes=[dict(id='a', state='Alive')], downloads=[])
        guard = dict(model='org/name', instance='', nodes=['a'], placement=[], downloads=[])
        encode = lambda: quote(json.dumps(guard))
        self.assertTrue(check(state,'old',encode()))
        self.assertFalse(check(state,'old','invalid'))
        for change in (dict(active=1), dict(primary=False), dict(leader='b'), dict(stable=False),
                       dict(deployments=[old,old]), dict(downloads=['new']),
                       dict(nodes=state['nodes']+[dict(id='b', state='Alive')]),
                       dict(deployments=[dict(old,model='org/changed')])):
            self.assertFalse(check(dict(state,**change),'old',encode()))
        old['hold'] = None
        state['instances'] = [dict(id='live', nodes=['a'], deployment='old', model='org/name', ready=True, failed=False)]
        self.assertFalse(check(state,'old',encode()))
        guard.update(instance='live',placement=['a'])
        self.assertTrue(check(state,'old',encode()))
        state['instances'][0]['failed'] = True
        self.assertFalse(check(state,'old',encode()))

class Shutdown(unittest.TestCase):
    def test_runner_activity_is_not_ignored(self):
        state=NS(instances={},deployments={},downloads={},tasks={})
        serving=NS(open_requests=lambda:[],runner_tasks=lambda:{'runner':['task']})
        node=NS(node_id='mac', worker=NS(serving=serving), api=NS(paused=False), master=True,
                event_router=NS(session_id=NS(master_node_id='mac')), _cluster_state=lambda:state,
                membership=NS(view=lambda:NS(self_state='Alive',quorum='Majority',reachable=1,last_known=1,members=[])))
        self.assertTrue(snapshot(node)['runnerOnly'])
        self.assertEqual(snapshot(node)['active'],1)
        state.tasks[1]=record('TextGeneration')
        self.assertFalse(snapshot(node)['runnerOnly'])
        state.tasks.clear()
        serving.open_requests=lambda:[1]
        self.assertFalse(snapshot(node)['runnerOnly'])
