import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMobileProduct, mobileMoneyCents, canOrderQuantity, receivedOrderID, retainedAttemptKey, resolveProductImage } from '../src/utils/centralCatalog.ts';

const product=(extra={})=>({id:'7',name:'Ürün',price:'10.20',saleEnabled:true,salePrice:'9.10',stock:'3',isActive:true,isCampaign:true,category:'Gıda',...extra});
test('central numeric string ID, barcode, stock and valid campaign survive',()=>{
 const p=normalizeMobileProduct(product({barcode:'00123'}));
 assert.equal(p.id,'7');assert.equal(p.barcode,'00123');assert.equal(p.salePrice,9.1);assert.equal(p.isCampaign,true);assert.deepEqual(p.category,['Gıda']);
 assert.equal(mobileMoneyCents('1.01'),101);
 assert.equal(normalizeMobileProduct(product({saleEnabled:false,isCampaign:true})).isCampaign,false);
});
test('invalid API records and fractional money are rejected without demo fallback',()=>{
 for(const p of [product({price:'NaN'}),product({price:'1.005'}),product({stock:undefined}),product({isActive:false})])assert.throws(()=>normalizeMobileProduct(p));
 assert.equal(canOrderQuantity(normalizeMobileProduct(product({stock:0})),1),false);
 assert.equal(canOrderQuantity(normalizeMobileProduct(product({stock:1})),2),false);
});
test('only a server-issued order ID can open the success screen',()=>{
 assert.equal(receivedOrderID({orderId:'real-server-id'}),'real-server-id');
 assert.throws(()=>receivedOrderID({message:'ok'}));
});
test('absolute ERP images survive without a HereveMarket public prefix',()=>{
 assert.equal(resolveProductImage('https://erp.example/api/product-images/1.jpg','https://api.example'),'https://erp.example/api/product-images/1.jpg');
 assert.equal(resolveProductImage('uploads/1.jpg','https://api.example'),'https://api.example/public/uploads/1.jpg');
 assert.equal(resolveProductImage('javascript:alert(1)','https://api.example'),'');
});
test('retry keys persist across relaunch and edits cannot silently create another order',async()=>{
 const values=new Map();const storage={getItem:async k=>values.get(k)??null,setItem:async(k,v)=>values.set(k,v)};
 assert.equal(await retainedAttemptKey('hash',storage,()=> 'first'),'first');
 assert.equal(await retainedAttemptKey('hash',storage,()=> 'second'),'first');
 await assert.rejects(retainedAttemptKey('changed',storage,()=> 'third'));
});
