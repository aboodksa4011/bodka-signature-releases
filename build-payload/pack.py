import os, shutil, zipfile, hashlib, urllib.request

os.makedirs('build-out/work', exist_ok=True)
with zipfile.ZipFile('build-out/dl/BODKA-PS5-Edition-10.0.0-win-x64.zip', 'r') as z:
    z.extractall('build-out/work')

src_dir = 'build-out/work/BODKA-PS5-Edition-10.0.0-win-x64'
out_dir = 'build-out/work/BODKA-PS5-Edition-10.0.1-win-x64'
shutil.move(src_dir, out_dir)

# Overlay fresh v10.0.1 exe, serve.mjs, and updated renderer files
shutil.copy2('build-out/exe/BODKA-PS5-Edition.exe', os.path.join(out_dir, 'BODKA-PS5-Edition.exe'))
shutil.copy2('build-payload/serve.mjs', os.path.join(out_dir, 'serve.mjs'))
for rel in [
    'renderer/js/bodka-bridge.js',
    'renderer/js/views/bodkaSettings.js',
    'renderer/js/views/settingsSchema.js',
    'renderer/js/ui/dialogs.js',
    'renderer/css/bodka-rtl-fix.css',
]:
    shutil.copy2(os.path.join('build-payload', rel), os.path.join(out_dir, rel))

# Build realism-4k-mod (ReShade 6.9.1 + open-source shaders + BODKA_4K_Reality_Master.fx)
rdir = os.path.join(out_dir, 'realism-4k-mod')
sdir = os.path.join(rdir, 'Shaders')
tdir = os.path.join(rdir, 'Textures')
os.makedirs(sdir, exist_ok=True)
os.makedirs(tdir, exist_ok=True)

def dl(url, dst):
    req = urllib.request.Request(url, headers={'User-Agent': 'BODKA-Builder/10.0.1'})
    with urllib.request.urlopen(req, timeout=60) as r:
        open(dst, 'wb').write(r.read())

rs_exe = 'build-out/dl/ReShade_Setup_6.9.1.exe'
dl('https://reshade.me/downloads/ReShade_Setup_6.9.1.exe', rs_exe)
with zipfile.ZipFile(rs_exe, 'r') as z:
    for n in z.namelist():
        if os.path.basename(n).lower() == 'reshade64.dll':
            open(os.path.join(rdir, 'ReShade64.dll'), 'wb').write(z.read(n))

packs = [
    ('reshade-shaders.zip', 'https://github.com/crosire/reshade-shaders/archive/refs/heads/slim.zip'),
    ('qUINT.zip', 'https://github.com/martymcmodding/qUINT/archive/refs/heads/master.zip'),
    ('iMMERSE.zip', 'https://github.com/martymcmodding/iMMERSE/archive/refs/heads/main.zip'),
    ('SweetFX.zip', 'https://github.com/CeeJayDK/SweetFX/archive/refs/heads/master.zip'),
]
for fn, url in packs:
    zp = os.path.join('build-out/dl', fn)
    dl(url, zp)
    with zipfile.ZipFile(zp, 'r') as z:
        for info in z.infolist():
            if info.is_dir():
                continue
            parts = info.filename.replace('\\', '/').split('/')
            low = [x.lower() for x in parts]
            if 'shaders' in low:
                idx = low.index('shaders')
                dst = os.path.join(sdir, *parts[idx + 1:])
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                open(dst, 'wb').write(z.read(info.filename))
            elif 'textures' in low:
                idx = low.index('textures')
                dst = os.path.join(tdir, *parts[idx + 1:])
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                open(dst, 'wb').write(z.read(info.filename))

for fn in [
    'PD80_04_Contrast_Brightness_Saturation.fx',
    'PD80_04_Color_Balance.fx',
    'PD80_02_Bloom.fx',
    'PD80_03_Filmic_Adaptation.fx',
    'PD80_03_Shadows_Midtones_Highlights.fx',
    'PD80_00_Base_Effects.fxh',
    'PD80_00_Color_Spaces.fxh',
    'PD80_00_Blend_Modes.fxh',
    'PD80_00_Noise_Samplers.fxh',
]:
    dl(f'https://raw.githubusercontent.com/prod80/prod80-ReShade-Repository/master/Shaders/{fn}', os.path.join(sdir, fn))

for png in ['pd80_bluenoise.png', 'pd80_bluenoise_rgba.png', 'pd80_gaussnoise.png']:
    dl(f'https://raw.githubusercontent.com/prod80/prod80-ReShade-Repository/master/Textures/{png}', os.path.join(tdir, png))

# Copy custom BODKA 4K shader + presets
shutil.copy2('build-payload/realism/BODKA_4K_Reality_Master.fx', os.path.join(sdir, 'BODKA_4K_Reality_Master.fx'))
shutil.copy2('build-payload/realism/BODKA_4K_Ultra_Realism.ini', os.path.join(rdir, 'BODKA_4K_Ultra_Realism.ini'))
shutil.copy2('build-payload/realism/BODKA_4K_SplitScreen_Compare.ini', os.path.join(rdir, 'BODKA_4K_SplitScreen_Compare.ini'))

# Zip BODKA-PS5-Edition-10.0.1-win-x64.zip
zip_out = 'build-out/BODKA-PS5-Edition-10.0.1-win-x64.zip'
with zipfile.ZipFile(zip_out, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for dp, _, fns in os.walk(out_dir):
        for fn in fns:
            full = os.path.join(dp, fn)
            arc = os.path.relpath(full, 'build-out/work').replace('\\', '/')
            zf.write(full, arc)

sz = os.path.getsize(zip_out)
h = hashlib.sha256()
with open(zip_out, 'rb') as f:
    for chunk in iter(lambda: f.read(1048576), b''):
        h.update(chunk)
print(f'CLOUD_ZIP_BYTES={sz}')
print(f'CLOUD_ZIP_SHA256={h.hexdigest()}')
