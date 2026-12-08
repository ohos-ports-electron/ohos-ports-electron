#!/usr/bin/env python3
"""Static release-contract checks for the sheetjs-npm-publisher port."""
import argparse
import json
import pathlib
import re
import sys

PORT = pathlib.Path(__file__).resolve().parents[2]
parser = argparse.ArgumentParser()
parser.add_argument('--bundle')
args = parser.parse_args()

lock = json.loads((PORT / 'electron-oh' / 'inputs.lock.json').read_text())
inventory = json.loads((PORT / 'electron-oh' / 'package-inventory.json').read_text())
checks = []


def check(name, ok, detail=''):
    checks.append({'check': name, 'ok': bool(ok), 'detail': detail})
    if not ok:
        print('FAIL ' + name + ' ' + detail, file=sys.stderr)


check('candidate identity', lock['candidate']['name'] == '@ohos-ports-electron/sheetjs-npm-publisher')
check('candidate version', lock['candidate']['version'] == '1.0.0-electron-oh.0')
check('candidate sha256 format', bool(re.fullmatch(r'[a-f0-9]{64}', lock['candidate']['sha256'])), lock['candidate']['sha256'])
check('candidate integrity format', lock['candidate']['integrity'].startswith('sha512-'))
check('required dist tags', lock.get('requiredDistTags') == ['latest', 'beta'], str(lock.get('requiredDistTags')))
check('repository identity', lock['repository']['directory'] == 'ports/sheetjs-npm-publisher/1.0.0')
check('package inventory', len(inventory) == 4 and inventory.get('index.js') == 'd8695dbe33829d81fabf2b55fbcd46d7a3be433fc8fbc4d2a99e8de7ebcefd70')
check('no source patch', lock.get('patches') == [] and not any((PORT / 'patchs').glob('*.patch')))
pkg = json.loads((PORT / 'files' / 'package.json').read_text())
check('no lifecycle scripts', not any(k in pkg.get('scripts', {}) for k in ('preinstall', 'install', 'postinstall')))
check('public identity', pkg['name'] == '@ohos-ports-electron/sheetjs-npm-publisher' and pkg['version'] == '1.0.0-electron-oh.0')
if args.bundle:
    import hashlib
    tgz = pathlib.Path(args.bundle) / 'candidate.tgz'
    check('frozen bundle sha256', tgz.is_file() and hashlib.sha256(tgz.read_bytes()).hexdigest() == lock['candidate']['sha256'])

print(json.dumps({'status': 'passed' if all(c['ok'] for c in checks) else 'failed', 'checks': checks}, indent=2))
raise SystemExit(0 if all(c['ok'] for c in checks) else 1)
