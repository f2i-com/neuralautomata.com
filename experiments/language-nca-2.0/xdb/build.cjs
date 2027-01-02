// Build from the local, trusted SoftN source tree. No network or dependency installation.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const sdk = process.env.SOFTN_SDK || path.resolve(__dirname,'../../../../softn-upgrade');
if (!sdk || !path.isAbsolute(sdk)) throw Error('Set SOFTN_SDK to an absolute SoftN SDK path');
const core = path.join(sdk, 'packages', '@softn', 'core');
const read = file => fs.readFileSync(path.join(core, file), 'utf8').replace(/\r\n/g, '\n');
const {name, version, license} = JSON.parse(read('package.json'));
if (name !== '@softn/core' || version !== '0.0.71' || license !== 'Apache-2.0' || esbuild.version !== '0.28.2')
  throw Error('Expected @softn/core 0.0.71 (Apache-2.0) and esbuild 0.28.2');

const banner = [
  '/*! Language NCA 2.0. Rebuild with xdb/build.cjs.',
  'Includes @softn/core ' + version + '. Bundled and minified for offline use,',
  'with browser storage, native transport and host debug detection disabled.',
  read('NOTICE'), read('LICENSE'), '*/'
].join('\n');
const result = esbuild.buildSync({
  absWorkingDir: __dirname, entryPoints: ['adapter.mjs'], write: false, bundle: true,
  alias: {'softn-xdb': path.join(core, 'src/runtime/xdb-service.ts')},
  platform: 'browser', format: 'iife', globalName: 'Saved20', target: 'es2022',
  minify: true, legalComments: 'inline', banner: {js: banner},
  // XDB accepts an explicit storage provider. Remove even incidental probes of the
  // host (debug flag, storage quota, native loader) from this standalone build.
  define: {globalThis: '{}', localStorage: 'undefined', window: 'undefined',
           process: 'undefined', 'import.meta': 'undefined'},
  footer: {js: 'if (typeof self === "object") self.Saved20 = Saved20; if (typeof module === "object" && module.exports) module.exports = Saved20;'}
});
const bundle = result.outputFiles[0].contents;
const file = path.join(__dirname, '../viewer/saved.js');
if (process.argv.includes('--check')) {
  if (!fs.readFileSync(file).equals(Buffer.from(bundle))) throw Error('Rebuild viewer/saved.js');
} else {
  fs.writeFileSync(file, bundle);
}
console.log('viewer/saved.js', bundle.length, 'bytes, @softn/core', version, 'esbuild', esbuild.version);
