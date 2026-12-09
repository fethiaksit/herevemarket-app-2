import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeMobileProduct,
  mobileMoneyCents,
  canOrderQuantity,
  receivedOrderID,
  retainedAttemptKey,
  existingMobileAttempt,
  shouldClearAttemptOnError,
  resolveProductImage,
  MOBILE_ATTEMPT_KEY,
} from '../src/utils/centralCatalog.ts';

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
test('image URL resolver supports https, http, relative, /api/product-images, /public/uploads/products and rejects empty/unsafe',()=>{
 assert.equal(resolveProductImage('https://erp.example/api/product-images/1.jpg','https://api.example'),'https://erp.example/api/product-images/1.jpg');
 assert.equal(resolveProductImage('http://erp.local/img.png','https://api.example'),'http://erp.local/img.png');
 assert.equal(resolveProductImage('/api/product-images/42','https://api.example'),'https://api.example/api/product-images/42');
 assert.equal(resolveProductImage('/public/uploads/products/1.jpg','https://api.example'),'https://api.example/public/uploads/products/1.jpg');
 assert.equal(resolveProductImage('uploads/products/1.jpg','https://api.example'),'https://api.example/public/uploads/products/1.jpg');
 assert.equal(resolveProductImage('/uploads/products/1.jpg','https://api.example'),'https://api.example/public/uploads/products/1.jpg');
 assert.equal(resolveProductImage('','https://api.example'),'');
 assert.equal(resolveProductImage('   ','https://api.example'),'');
 assert.equal(resolveProductImage(undefined,'https://api.example'),'');
 assert.equal(resolveProductImage('javascript:alert(1)','https://api.example'),'');
 assert.equal(resolveProductImage('data:image/png;base64,AAA','https://api.example'),'');
 assert.equal(resolveProductImage('//cdn.example/1.jpg','https://api.example'),'');
});
test('retry keys persist across relaunch, timeout and 503 pause; terminal errors clear key; corrupted storage recovers',async()=>{
 const values=new Map();
 const storage={
   getItem:async k=>values.get(k)??null,
   setItem:async(k,v)=>{values.set(k,v);},
   removeItem:async k=>{values.delete(k);}
 };
 assert.equal(await retainedAttemptKey('hash',storage,()=> 'uuid-1'),'uuid-1');
 // Simulate timeout (status 0) and 503 pause -> key must NOT be cleared
 assert.equal(shouldClearAttemptOnError(0),'false'==='true');
 assert.equal(shouldClearAttemptOnError(503,'CHECKOUT_PAUSED'),false);
 assert.equal(shouldClearAttemptOnError(500),false);
 // Simulate app kill & relaunch with same payload hash -> returns same key
 assert.equal(await existingMobileAttempt('hash',storage),'uuid-1');
 assert.equal(await retainedAttemptKey('hash',storage,()=> 'uuid-2'),'uuid-1');
 // Changing payload while attempt is pending must reject
 await assert.rejects(retainedAttemptKey('changed',storage,()=> 'uuid-3'));
 // Terminal rejections clear attempt key
 assert.equal(shouldClearAttemptOnError(400),true);
 assert.equal(shouldClearAttemptOnError(422),true);
 assert.equal(shouldClearAttemptOnError(409,'PRICE_CHANGED'),true);
 assert.equal(shouldClearAttemptOnError(409,'INSUFFICIENT_STOCK'),true);
 assert.equal(shouldClearAttemptOnError(409,'IDEMPOTENCY_CONFLICT'),true);
 // Corrupted storage recovers cleanly
 values.set(MOBILE_ATTEMPT_KEY,'{broken-json');
 assert.equal(await existingMobileAttempt('hash',storage),undefined);
 assert.equal(values.has(MOBILE_ATTEMPT_KEY),false);
});
