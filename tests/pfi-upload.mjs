import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Only the transport and unrelated tax helper are stubbed. Run in a standalone Node 24 process.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/services/api' || specifier === '@/utils/poTax') {
      const mock = "export const API_BASE_URL='https://example.invalid/api', getAuthToken=()=>({token:'test'}), apiRequest=()=>{throw Error('unexpected request')}, parseTaxRate=()=>0;";
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(mock) };
    }
    return next(specifier, context);
  }
});
const { procurementApi: api } = await import('../src/services/procurementApi.ts');
let result, req;
globalThis.fetch = async (url, opts) => {
  assert.equal(url, 'https://example.invalid/api/mrfs/MRF-1/procurement-documents');
  req = opts;
  return result;
};
const doc={file:new File(['x'],'sample.pdf'),type:'pfi',remarks:'sample'};
async function post(status,data,documents=[doc]){
result=new Response(typeof data==='string'?data:JSON.stringify(data),{status});
return api.uploadProcurementDocuments('MRF-1',{documents});
}
let r=await post(201,{success:true,data:{documents:[{id:1}],failed:[]}});
assert.equal(r.success,true);
assert.equal(req.body.get('file').name,'sample.pdf');
assert.equal(req.body.get('type'),'pfi');
assert.equal(req.body.get('remarks'),'sample');
assert.equal(req.headers.Accept,'application/json');
r=await post(200,{data:{documents:[{id:1}],failed:[{index:1,error:'bad'}]}},[doc,doc]);
assert.equal(req.body.get('documents[1][type]'),'pfi');
assert.equal(r.data.failed[0].index,1);
assert.equal(r.success,true);
for(const status of [200,401,403,413,500]){r=await post(status,'<html>secret</html>');
assert.equal(r.success,false);
assert.ok(r.error.includes(String(status)));
assert.ok(!r.error.includes('secret'))}
r=await post(422,{errors:{file:['Invalid PDF']}});
assert.match(r.error,/Invalid PDF/);
r=await post(422,{data:{failed:[{index:0,error:'Denied'}]}});
assert.equal(r.data.failed[0].error,'Denied');
console.log('9 client scenarios passed')