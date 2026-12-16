import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {MANAGER_ORIGINS} from '../dist/core/manager-profile.js';

const artwork=[
  {
    "id": "former-player",
    "originalSha256": "704354d428670330a33e63ef72baa648e7e8c73a391f1d4f3a52c8c8a641d56d",
    "webSha256": "f9dbd69bee991a2d76671afeb6dfd6f6a96548fbb92cb363aed0a2e15b5c393f"
  },
  {
    "id": "theorist",
    "originalSha256": "76715ea122aecd0f6c08937e2d0a8eaa3e6d1434d9fb34bb2224bc24077de581",
    "webSha256": "4e591443606d9e411efcb6f56713efa1b4755598ff7299607d498383f5350a77"
  },
  {
    "id": "custom",
    "originalSha256": "c1ae9eef6d11e7227029fd32ccdf2f263022f7d8b761ba87443f2c795a312f2c",
    "webSha256": "8019d311926ecf4ef7034833b3e91ba575b37b74e3c919d463b85146812a1a77"
  }
];
test('manager origin artwork preserves all three original illustrations and their local web derivatives',()=>{
  assert.deepEqual(artwork.map(item=>item.id),[...MANAGER_ORIGINS]);
  for(const item of artwork){
    const png=readFileSync(new URL('../docs/artwork/coaches/'+item.id+'.png',import.meta.url));
    const webp=readFileSync(new URL('../src/app/artwork/coaches/'+item.id+'.webp',import.meta.url));
    assert.equal(createHash('sha256').update(png).digest('hex'),item.originalSha256);
    assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16),1122);
    assert.equal(png.readUInt32BE(20),1402);
    assert.equal(createHash('sha256').update(webp).digest('hex'),item.webSha256);
    assert.equal(webp.subarray(0,4).toString(),'RIFF');
    assert.equal(webp.subarray(8,12).toString(),'WEBP');
    assert.ok(webp.length<100_000);
  }
});
