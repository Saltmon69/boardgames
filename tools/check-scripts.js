// Vérifie que le JavaScript de chaque page (scripts dans le HTML et fichiers .js) se lit sans erreur de syntaxe.
// Lancer depuis la racine du dépôt : node tools/check-scripts.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '..');
const skip = new Set(['.git', 'node_modules', 'vendor']);
let files = 0, errors = 0;
function walk(dir){
  for(const name of fs.readdirSync(dir)){
    if(skip.has(name)) continue;
    const p = path.join(dir, name), rel = path.relative(root, p);
    if(fs.statSync(p).isDirectory()){ walk(p); continue; }
    const sources = [];
    if(name.endsWith('.html')){
      const html = fs.readFileSync(p, 'utf8'), re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
      let m, n = 0; while((m = re.exec(html))) sources.push([rel + ' (script ' + (++n) + ')', m[1]]);
    } else if(name.endsWith('.js')) sources.push([rel, fs.readFileSync(p, 'utf8')]);
    for(const [label, code] of sources){
      // Module ES (script k6 des stress tests) : pas lisible par vm.Script, ignoré ici.
      if(/^\s*import\s[^;]+\sfrom\s/m.test(code)) continue;
      files++;
      try{ new vm.Script(code, { filename:label }); }
      catch(e){ errors++; console.error('✗ ' + label + ' : ' + e.message); }
    }
  }
}
walk(root);
console.log(errors ? `${errors} erreur(s) sur ${files} scripts.` : `${files} scripts vérifiés, aucune erreur de syntaxe.`);
process.exit(errors ? 1 : 0);
