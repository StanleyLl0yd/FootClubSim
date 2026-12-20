import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {defineConfig} from 'vite';

// Dedicated native evidence build. Never used by the production build
// or Pages workflow; no runtime switch, query parameter or game hook.
const directory=process.env.FOOTCLUBSIM_EXTRA_FIXTURE_DIR;
assert.ok(directory);
const fixture=JSON.parse(readFileSync(join(directory,'fixture.json'),'utf8'));
const controlled=fixture.controlled;
if(controlled){
  assert.match(fixture.careerId,/^lp-career-m2-native-evidence-[1-9]\d*$/u);
  assert.ok(Number.isInteger(controlled.position)&&controlled.position>=1&&controlled.position<=15);
  assert.equal(controlled.ids.length,2);
  assert.equal(new Set(controlled.ids).size,2);
}
const projection={
  name:'isolated-m2-extra-stage-evidence',
  enforce:'pre',
  transform(code,id){
    if(!controlled||!id.replaceAll('\\','/').endsWith('/src/core/m2-playable-standings.ts'))return null;
    const declaration='export function deriveM2PlayableStandings(';
    assert.equal(code.split(declaration).length,2);
    const original=code.replace(declaration,'function deriveOriginalM2PlayableStandings(');
    const decision=JSON.stringify({careerId:fixture.careerId,...controlled});
    return {code:original+`\nexport function deriveM2PlayableStandings(
      ...args:Parameters<typeof deriveOriginalM2PlayableStandings>
    ):ReturnType<typeof deriveOriginalM2PlayableStandings>{
      const result=deriveOriginalM2PlayableStandings(...args);
      const decision=${decision};
      if(!result||args[0].careerId!==decision.careerId||args[2].revision!==240)return result;
      return result.map(row=>decision.ids.includes(row.clubId)?
        {...row,position:decision.position,positionEnd:decision.position+1,
          unresolved:'EXTRA_MATCH_REQUIRED' as const}:row);
    }\n`,map:null};
  },
};
export default defineConfig({
  plugins:[projection],
  build:{outDir:'web-dist-extra-evidence',emptyOutDir:true},
  preview:{host:'127.0.0.1'},
});
