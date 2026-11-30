# 6학년 창체(자율·동아리·진로) 문장 → data/g6-cc.js
# 원본: source.json (선생님 hwpx 「자율,동아리,진로 평어(2026-2학기)」에서 뽑음) + out/*.json (같은 말투로 늘린 문장)
# 실행: PYTHONUTF8=1 python tools/cc/build_cc.py [--write]
import json, os, sys, glob
S = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(S, '..', '..', 'data', 'g6-cc.js')
src = json.load(open(os.path.join(S, 'source.json'), encoding='utf-8'))
add = {}
for p in glob.glob(os.path.join(S, 'out', '*.json')):
    for k, v in json.load(open(p, encoding='utf-8')).items():
        add.setdefault(k, []).extend(v)
problems, subjects, seen = [], [], {}
for area in ['자율', '동아리', '진로']:
    items = []
    for a in src[area]:
        arr = [x.strip() for x in a['s'] + add.get(a['name'], [])]
        if len(arr) < 8: problems.append(f"{area} {a['name']}: {len(arr)}개")
        heads = {}
        for x in arr:
            if not (x.endswith('.') and 0xAC00 <= ord(x[-2]) <= 0xD7A3 and (ord(x[-2]) - 0xAC00) % 28 in (16, 10)):
                problems.append(f"{a['name']} 끝말: {x[-12:]}")
            if not (25 <= len(x) <= 130): problems.append(f"{a['name']} 길이 {len(x)}: {x[:20]}")
            if x[:8] in heads: problems.append(f"{a['name']} 첫머리 겹침: {x[:8]}")
            heads[x[:8]] = 1
            if x in seen: problems.append(f"{a['name']} 중복: {x[:25]}")
            seen[x] = 1
        items.append({'code': a['name'], 'area': '', 'std': a['name'], 'c': [], 'v': [arr, [], []]})
    subjects.append({'name': area, 'cc': True, 'items': items})
print('활동', sum(len(s['items']) for s in subjects), '문장', len(seen))
print('문제', len(problems)); print('\n'.join(problems[:60]))
if '--write' in sys.argv:
    open(OUT, 'w', encoding='utf-8').write('window.PY_CC = ' + json.dumps({'grade': 6, 'source': '자율,동아리,진로 평어(2026-2학기)', 'subjects': subjects}, ensure_ascii=False, indent=0) + ';\n')
    print('저장', OUT)
