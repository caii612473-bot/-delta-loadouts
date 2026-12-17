"""Exercise the archive updater on temporary files, without touching the network."""
import datetime as dt
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'tools' / 'update-market.py'
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('market_archive', SCRIPT)
updater = importlib.util.module_from_spec(spec)
spec.loader.exec_module(updater)


class ArchiveTests(unittest.TestCase):
    def test_preserves_gaps_and_precision(self):
        t = dt.datetime(2026, 11, 2, 8, tzinfo=updater.ZONE)
        row = {t: 1.5, t + updater.HOUR: 1.5, t + 4 * updater.HOUR: 2}
        packed = updater.pack(row)
        self.assertEqual(packed['ticks'], [[1.5, 2], [None, 2], 2])
        self.assertEqual(packed['samples'], 3)
        self.assertEqual(updater.unpack(packed), row)
        for bad in [dict(hours=4), dict(samples=0), dict(ticks=[[0, 5]]),
                    dict(ticks=[[-8, 5]]), dict(ticks=[[1, 9000000]]),
                    dict(start='2026-11-02T08:00+00:00')]:
            with self.assertRaises(ValueError):
                updater.unpack(dict(packed, **bad))

    def test_validate_before_merge(self):
        now = dt.datetime(2026, 11, 2, 8, tzinfo=updater.ZONE)
        labels = ['2026-11-02 05:00', '2026-11-02 06:00', '2026-11-02 07:00', '2026-11-02 08:00']
        valid = dict(labels=labels, values=[None, 0, 200.5, 700])
        self.assertEqual(updater.parse_response(valid, now), {now - updater.HOUR: 200.5, now: 700})
        for fields in [dict(labels=labels[:3]), dict(labels=labels[::-1]), dict(labels=labels[:3] + ['2026-11-02 09:00']),
                       dict(labels=labels[:3] + [labels[2]]), dict(labels=labels[:3] + ['2026-11-02 07:10']),
                       dict(values=[0] * 4), dict(values=[0, 1, 2, -8]), dict(values=[0, 1, 2, True]),
                       dict(values=[0, 1, 2, float('nan')])]:
            with self.assertRaises(ValueError):
                updater.parse_response(dict(valid, **fields), now)

    def test_batch_rollback_and_repeat(self):
        with tempfile.TemporaryDirectory() as tmp:
            dst = Path(tmp)
            (dst / 'tools').mkdir()
            script = dst / 'tools' / SCRIPT.name
            shutil.copyfile(SCRIPT, script)
            folder = dst / 'data' / 'market'
            shutil.copytree(ROOT / 'data' / 'market', folder)
            items = updater.load_js(folder / 'items.js', 'window.DELTA_MARKET = ', ';\n')['items']
            first = items[0]
            second = next(i for i in items if i['group'] != first['group'])
            filename = folder / (updater.GROUPS[first['group']] + '.js')
            row = updater.load_js(filename, updater.HEAD, updater.TAIL)[first['id']]
            data = updater.unpack(row)
            t = min(data)
            # Backfill an earlier real-time slot in the temporary fixture.
            source = dict(labels=[(t - updater.HOUR).strftime('%Y-%m-%d %H:00'), t.strftime('%Y-%m-%d %H:00'),
                                  max(data).strftime('%Y-%m-%d %H:00')], values=[89, None, 67.5])
            (dst / (first['id'] + '.json')).write_text(json.dumps(source), encoding='utf-8')
            def snapshot():
                return {f.name: f.read_bytes() for f in folder.glob('*.js')}
            def update(*extra):
                return subprocess.run([sys.executable, str(script), '--from-dir', tmp, '--item', first['name'], *extra],
                                      capture_output=True, text=True, timeout=25)
            original = snapshot()
            failure = update('--item', second['id'])
            self.assertNotEqual(failure.returncode, 0)
            self.assertIn(second['name'], failure.stderr)
            self.assertEqual(snapshot(), original)
            applied = update()
            self.assertEqual(applied.returncode, 0, applied.stderr)
            new_files = snapshot()
            self.assertNotEqual(new_files, original)
            new = updater.unpack(updater.load_js(filename, updater.HEAD, updater.TAIL)[first['id']])
            self.assertEqual(len(new), len(data) + 1)
            self.assertEqual(new[t], data[t])
            self.assertEqual(new[max(data)], 67.5)
            self.assertEqual(new[t - updater.HOUR], 89)
            self.assertEqual(update().returncode, 0)
            self.assertEqual(snapshot(), new_files)
            (dst / (first['id'] + '.json')).write_text(json.dumps(dict(labels=source['labels'][:1], values=[99])))
            self.assertNotEqual(update().returncode, 0)
            self.assertEqual(snapshot(), new_files)


if __name__ == '__main__':
    unittest.main()
