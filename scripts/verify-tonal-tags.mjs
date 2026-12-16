import { runnerImport } from 'vite';

// Use the app's TypeScript and ?raw loader without starting the web server.
const engineModule = async name =>
  (await runnerImport(`./src/engine/${name}.ts`, { configFile: false })).module;
const { TEMPLATE_ORDER, buildBaseBlueprints } = await engineModule('harmonyEngine');
const { isMinorTemplate } = await engineModule('songForms');
const { AUTHORED_TEMPLATE_TONAL_TAGS, validateAuthoredTemplateTonalTags } = await engineModule('tonalContext');

const ids = new Set(TEMPLATE_ORDER);
const errors = validateAuthoredTemplateTonalTags(TEMPLATE_ORDER, buildBaseBlueprints, isMinorTemplate);
if (ids.size !== TEMPLATE_ORDER.length) errors.push('Duplicate template in TEMPLATE_ORDER');
for (const id of Object.keys(AUTHORED_TEMPLATE_TONAL_TAGS)) {
  if (!ids.has(id)) errors.push(`[${id}] tonal tags have no matching template in TEMPLATE_ORDER`);
}
if (errors.length) {
  console.error(['Authored tonal tag validation failed', ...errors].join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Validated tonal tags for ${ids.size} templates`);
}
