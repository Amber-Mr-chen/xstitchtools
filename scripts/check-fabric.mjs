// Run with node --experimental-strip-types scripts/check-fabric.mjs
import assert from 'node:assert/strict'
import {readFabric,cutSize,makerHref,validField} from '../lib/fabric.ts'

assert.equal(readFabric('').source,'example')
assert.deepEqual(readFabric('?w=112&h=75&ct=16'),{source:'pattern',values:['112','75','16','3']})
for(const search of ['?w=112&ct=16','?w=&h=75&ct=16','?w=10&w=112&h=75&ct=16','?w=112&h=75&ct=41','?w=112&h=75.1&ct=16','?w=112&h=75&ct=1e1','?w=-112&h=75&ct=16','?w=112&h=10001&ct=16']){
 const input=readFabric(search)
 assert.equal(input.source,'invalid',search)
 assert.equal(input.values.every(validField),false)
}
assert.equal(cutSize(112,16,'3'),'13.00')
assert.equal(cutSize(75,16,'3'),'10.69')
assert.equal(cutSize(75,16,'3',true),'27.15')
assert.equal(cutSize(1,10,'.02'),'0.14')
assert.equal(cutSize(1,10,'.021'),'0.15')
assert.equal(makerHref(112,16),'/?ct=16&w=112#maker')
assert.equal(makerHref(161,16),'/?ct=16#maker')
