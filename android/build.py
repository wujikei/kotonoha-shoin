from pathlib import Path
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile

from entropy import prepare_prints
from neighborhoods import DEST as CENTRES, RADIUS, prepare_centres
from volumes import ROOT, CACHE, PUBLIC, internal, add, prepare, selections, sha

ANDROID = ROOT / 'android'
SDK = Path(os.environ['ANDROID_HOME'])
TOOLS = SDK / 'build-tools/34.0.0'
JAR = SDK / 'platforms/android-34/android.jar'
STORE = os.environ.pop('KOTO_KEY', '')
SECRET = os.environ.pop('KOTO_SIGN', '')


def run(*args, **opts):
    subprocess.run([str(arg) for arg in args], check=True, **opts)


def compile_shell(work, debug):
    shutil.copytree(ANDROID / 'res', work / 'res')
    shutil.copytree(ANDROID / 'src', work / 'src')
    manifest = (ANDROID / 'AndroidManifest.xml').read_text('utf-8')
    if debug:
        manifest = manifest.replace('package="jp.kotonoha.shoin"', 'package="jp.kotonoha.shoin.dev"')
        manifest = manifest.replace('android:name=".Shoin"', 'android:name="jp.kotonoha.shoin.Shoin"')
        manifest = manifest.replace('android:label="言の葉書院"', 'android:label="書院・校样" android:debuggable="true"')
    (work / 'AndroidManifest.xml').write_text(manifest, 'utf-8')
    aapt = TOOLS / 'aapt2.exe'
    run(aapt, 'compile', '--dir', 'res', '-o', 'compiled.zip', cwd=work)
    run(aapt, 'link', '-I', JAR, '--manifest', 'AndroidManifest.xml', '-o', 'shell.apk', 'compiled.zip', cwd=work)
    classes = work / 'classes'
    classes.mkdir()
    run('javac', '-J-Duser.language=en', '--release', '8', '-encoding', 'UTF-8', '-cp', JAR, '-d', classes,
        *sorted((work / 'src').rglob('*.java')), cwd=work)
    run('java', '-cp', TOOLS / 'lib/d8.jar', 'com.android.tools.r8.D8', '--min-api', '26',
        '--lib', JAR, '--output', work, *sorted(classes.rglob('*.class')), cwd=work)
    print('Native application and resources ready.')


def bundle(work):
    web = CACHE / 'web'
    run('node', ROOT / 'node_modules/vite/bin/vite.js', 'build', '--outDir', web, '--emptyOutDir',
        '--logLevel', 'warn', env={**os.environ, 'KOTO_SHELL':'1'}, cwd=ROOT)
    index = web / 'index.html'
    page = index.read_text('utf-8')
    assert '<head>' in page
    index.write_text(page.replace('<head>', '<head><script>window.shoinEdition=__POCKET_EDITION__;</script>'), 'utf-8')
    volumes = json.loads((CACHE / 'shelf.json').read_bytes())
    assert selections() == (volumes['photos'], volumes.get('field')), 'Rebuild the offline packs for changed frontispieces'
    covers = set(volumes['photos'])
    prints = prepare_prints(covers)
    assets = {p.relative_to(web).as_posix():p for p in web.rglob('*') if p.is_file()}
    for path in PUBLIC.rglob('*'):
        if not path.is_file():
            continue
        name = path.relative_to(PUBLIC).as_posix()
        if not internal(name, covers):
            continue
        if name.startswith('voices/'):
            name = name.removesuffix('.wav') + '.flac'
            path = CACHE / name
        if name in assets:
            raise ValueError(f'Duplicate content: {name}')
        assets[name] = prints.get(name, path)
    index = json.loads((CENTRES / 'index.json').read_bytes())
    if index['radius'] != RADIUS:
        raise ValueError('Rebuild the street excerpts before reusing the packs')
    assets['centres/atlas/streets/index.json'] = CENTRES / 'index.json'
    for tier in (2, 3):
        for key, size in index['tiers'][tier].items():
            name = f'{tier}/{key}.dat'
            assert (CENTRES / name).stat().st_size == size, name
            assets['centres/atlas/streets/' + name] = CENTRES / name
    if sum(k.startswith('atlas/prints/') for k in assets) < 125 or sum(k.startswith('voices/') for k in assets) < 21000:
        raise ValueError('Missing local recordings or prints. Run npm run restore.')
    print('Adding', len(assets), 'files')
    with ZipFile(work / 'shell.apk', 'a', allowZip64=False) as apk:
        add(apk, 'classes.dex', work / 'classes.dex')
        add(apk, 'assets/shelf.json', CACHE / 'shelf.json', ZIP_DEFLATED)
        for name, file in sorted(assets.items()):
            method = ZIP_DEFLATED if file.suffix in ('.css','.js','.html','.svg','.txt','.json','.jpg','.wasm') else ZIP_STORED
            add(apk, 'assets/site/' + name, file, method)
    if (work / 'shell.apk').stat().st_size >= 2**31 - 2_500_000:
        raise ValueError('Move a volume to the optional shelf before signing this APK.')


def sign(work, debug):
    signer = ('java', '-jar', TOOLS / 'lib/apksigner.jar')
    run(TOOLS / 'zipalign.exe', '-f', '-p', '4', 'shell.apk', 'aligned.apk', cwd=work)
    run(*signer, 'sign', '--ks', STORE, '--ks-key-alias', 'shoin', '--ks-pass', 'env:KOTO_SIGN',
        '--key-pass', 'env:KOTO_SIGN', '--v1-signing-enabled', 'false', '--v4-signing-enabled', 'false', '--out', 'signed.apk',
        'aligned.apk', env={**os.environ, 'KOTO_SIGN':SECRET}, cwd=work)
    run(TOOLS / 'zipalign.exe', '-c', '-p', '4', 'signed.apk', cwd=work)
    run(*signer, 'verify', '--verbose', '--print-certs', 'signed.apk', cwd=work)
    target = CACHE / ('Kotonoha-dev.apk' if debug else 'Kotonoha.apk')
    source = work / 'signed.apk'
    if source.stat().st_size >= 2**31:
        raise ValueError('Signed APK exceeds the single-file size budget.')
    expected = sha(source)
    temp = target.with_suffix('.pending')
    shutil.copyfile(source, temp)
    if sha(temp) != expected:
        raise IOError('APK copy verification failed')
    temp.replace(target)
    print(target, target.stat().st_size, expected)


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--debug', action='store_true')
    args.add_argument('--native-only', action='store_true')
    args.add_argument('--reuse-packs', action='store_true')
    opts = args.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='shoin-') as folder:
        base = Path(folder)
        compile_shell(base, opts.debug)
        if not opts.native_only:
            if not opts.reuse_packs:
                prepare()
                prepare_centres()
            run(sys.executable, '-X', 'utf8', '-u', ANDROID / 'voices.py')
            bundle(base)
            sign(base, opts.debug)
