# 크롬 확장(extension/)을 배포용 zip으로 묶는다 → pyeongeo-neis.zip (시험용 localhost 주소·test 폴더는 뺌)
# 실행: PYTHONUTF8=1 python tools/pack_ext.py
import json, os, zipfile
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
E = os.path.join(R, 'extension')
m = json.load(open(os.path.join(E, 'manifest.json'), encoding='utf-8'))
for cs in m['content_scripts']:
    cs['matches'] = [u for u in cs['matches'] if 'localhost' not in u]
out = os.path.join(R, 'pyeongeo-neis.zip')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('pyeongeo-neis/manifest.json', json.dumps(m, ensure_ascii=False, indent=2))
    for f in ['bridge.js', 'filler.js', 'popup.html', 'popup.js', 'icon128.png']:
        z.write(os.path.join(E, f), 'pyeongeo-neis/' + f)
print('저장', os.path.abspath(out), m['version'])
