import { readFileSync, writeFileSync } from 'node:fs';
const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + read('style.css') + '</style>')
  .replace(/<script src="([a-z]+\.js)"><\/script>/g, (_, name) => '<script>\n' + read(name) + '\n</script>');
writeFileSync(new URL('Sonora.html', import.meta.url), html);
