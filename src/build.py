import re
t=open('template.html').read(); th=open('three.min.js').read(); g=open('game.js').read()
warn = th.split('\n',1)[0]
assert warn.startswith('console.warn') and warn.endswith(',')
th = '0,' + th.split('\n',1)[1]
t=t.replace('<\/script>','</script>')
out=t.replace('__THREE__', th).replace('__GAME__', g)
open('index.html','w').write(out)
parts=re.findall(r'<script>(.*?)</script>', out, re.S)
print('scripts', len(parts), 'bytes', len(out))
for i,p in enumerate(parts): open(f'chk{i}.js','w').write(p)
