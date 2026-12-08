#!/usr/bin/env python3
"""
Checks how catalog.py lists the system apps of the ShareOS releases, with
made-up releases (no network): package names, one entry per version, the
Kirkwood package in url (the only one boxes before ShareOS 0.3.0-beta.21
read) and the packages for other processors under "packages".

    tools/test-catalog.py
"""
import os, sys

os.environ.setdefault('GITHUB_REPOSITORY', 'test/test')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import catalog as c

failed = 0


def check(name, ok):
    global failed
    print(('PASS  ' if ok else 'FAIL  ') + name)
    failed += not ok


for n, want in [('htop-3.5.1.sapp', ('htop', '3.5.1', None)),
                ('htop-3.5.1.mips64.sapp', ('htop', '3.5.1', 'mips64')),
                ('xy-1.2.0-rc.1.mips64.sapp', ('xy', '1.2.0-rc.1', 'mips64')),
                ('xy-1.2.3-rc1.sapp', ('xy', '1.2.3-rc1', None)),
                ('a-1.0.armv5.sapp', None)]:
    m = c.SAPP_RE.match(n)
    check('name %s' % n, (m.groups() if m else None) == want)
check('.arch: known processors only', [bool(c.ARCH_RE.match(a)) for a in ('any', 'armv5', 'mips64', 'x86', '')] == [True, True, True, False, False])


def asset(tag, name, text=None):
    return {'name': name, 'browser_download_url': 'https://example.org/%s/%s' % (tag, name), 'size': 1, 'url': tag + '/' + name, 'text': text}


def package(tag, name, sha, arch):
    l = [asset(tag, name), asset(tag, name + '.sha256', sha * 64 + '  ' + name + '\n')]
    return l + ([asset(tag, name + '.arch', arch + '\n')] if arch else [])


new = {'draft': False, 'tag_name': 'v0.3.0-beta.21', 'published_at': 'b', 'prerelease': True, 'html_url': 'u',
       # GitHub lists the assets alphabetically: the MIPS64 package comes first
       'assets': package('b21', 'htop-3.5.1.mips64.sapp', '2', 'mips64') + package('b21', 'htop-3.5.1.sapp', '1', 'armv5')
       + package('b21', 'htop-3.6.0-rc1.mips64.sapp', '3', 'mips64') + package('b21', 'desktop-1.1.0.sapp', '4', 'any')}
old = {'draft': False, 'tag_name': 'v0.3.0-beta.20', 'published_at': 'a', 'prerelease': True, 'html_url': 'u',
       'assets': package('b20', 'htop-3.5.1.sapp', '5', None) + package('b20', 'htop-3.4.0.sapp', '6', None)}
texts = {a['url']: a['text'] for r in (new, old) for a in r['assets']}
c.releases = lambda repo=None: [new, old]
c.asset_text = lambda a: texts[a['url']]
c.raw_json = lambda repo, ref, path: {'id': path.split('/')[1], 'type': 'system', 'version': VERSION[path.split('/')[1]]}


class Any:
    """matches every version (the made-up app.json of each release)"""
    def __eq__(self, o): return True
    def __ne__(self, o): return False


VERSION = {'htop': Any(), 'desktop': Any()}
apps = {}
c.system_apps(apps)
hv = {v['version']: v for v in apps['htop']['versions']}
check('htop: one entry per version', sorted(hv) == ['3.4.0', '3.5.1', '3.6.0-rc1'])
v = hv['3.5.1']
check('3.5.1: url is the Kirkwood package of the newest release', v.get('url') == 'https://example.org/b21/htop-3.5.1.sapp' and v.get('sha256') == '1' * 64 and v.get('arch') == 'armv5')
check('3.5.1: the MIPS64 package under packages', v.get('packages') == {'mips64': {'url': 'https://example.org/b21/htop-3.5.1.mips64.sapp', 'sha256': '2' * 64, 'size': 1}})
v = hv['3.6.0-rc1']
check('3.6.0-rc1: only for MIPS64 – no url, so older boxes skip it', 'url' not in v and 'arch' not in v and set(v.get('packages', {})) == {'mips64'} and v['prerelease'])
v = hv['3.4.0']
check('3.4.0 (older release): Kirkwood without arch or packages', v.get('url', '').endswith('/htop-3.4.0.sapp') and 'arch' not in v and 'packages' not in v)
d = apps['desktop']['versions']
check('desktop: no programs (any)', len(d) == 1 and d[0].get('arch') == 'any' and 'packages' not in d[0])
print('%d failed' % failed)
sys.exit(1 if failed else 0)
