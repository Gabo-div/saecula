# Writes the classes a start goes through, for Android to compile them when it installs
# the app. To record them: a release built with -dontobfuscate, started a few times, then
#   adb shell am broadcast -a androidx.profileinstaller.action.SAVE_PROFILE com.saecula.app/androidx.profileinstaller.ProfileInstallReceiver
#   adb shell cmd package dump-profiles --dump-classes-and-methods com.saecula.app
#   adb pull /data/misc/profman/com.saecula.app-primary.prof.txt
#   python3 scripts/profile.py com.saecula.app-primary.prof.txt
import pathlib, re, sys

OUT = pathlib.Path(__file__).parents[1] / 'modules/opening/android/src/main/baseline-prof.txt'

rules = set()
for line in pathlib.Path(sys.argv[1]).read_text().splitlines():
    name, method = re.match(r'[HSP]*\[*L([^;]+);(->)?', line).groups()
    # androidx brings its own rules, and the names the compiler makes up change every time.
    if name.startswith('androidx/') or '$$' in name or '$-CC' in name:
        continue
    rules.add(f'L{name};')
    if method:
        rules.add(f'HSPL{name};->**(**)**')
OUT.write_text('\n'.join(sorted(rules)) + '\n')
