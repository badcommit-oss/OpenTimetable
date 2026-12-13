const fs = require('node:fs');
for (const name of fs.readdirSync(__dirname).filter(n => n.endsWith('.test.cjs')).sort()) {
  require('./' + name);
}
