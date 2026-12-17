const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(process.argv[2] || path.join(__dirname, '../dist'));
const get = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const index = get('index.html');
const js = [...index.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map(m=>m[1]);
const css = [...index.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["']/gi)].map(m=>m[1]);
for (const name of [...js,...css]) {
  if (/^data:/i.test(name)) continue;
  if (/^(https?:|\/\/)/i.test(name)) throw new Error('External entry dependency: '+name);
  assert.ok(fs.existsSync(path.resolve(root,name.split('?')[0])), 'Missing asset '+name);
}
for (const name of js) new vm.Script(get(name.split('?')[0]),{filename:name});
const globals = { console };globals.window = globals;globals.self=globals;
vm.createContext(globals);
for (const [file, name] of [
  ['terrain.js','MeadowTerrain'], ['grass.js','MeadowGrass'], ['trees.js','MeadowTrees'], ['sky.js','MeadowSky'], ['audio.js','MeadowAudio'],
]) {
  vm.runInContext(get(file), globals, {filename:file});
  assert.equal(typeof globals[name]?.build, 'function', name+'.build');
}
const terrain=globals.MeadowTerrain;
const ys = [];
for(let x=-230;x<=230;x+=5) for(let z=-400;z<=120;z+=5) {
  const y=terrain.height(x,z);
  assert.ok(Number.isFinite(y), 'Terrain at '+x+','+z);
  ys.push(y);
}
assert.ok(Math.max(...ys)-Math.min(...ys)>8);
assert.ok(!terrain.isForest(0,25), 'Spawn should be in the open');
console.log('PASS: offline entry assets, JavaScript syntax, five module exports, finite rolling terrain and open-meadow spawn.');
