import type { ProductDto } from '../services/api/products';

export const MOBILE_ATTEMPT_KEY = 'herevemarket-central-order-attempt-v1';
export function mobileMoneyCents(value: unknown): number {
  const raw=String(value);
  if ((typeof value!=='string' && typeof value!=='number') || !/^\d+(?:\.\d{1,2})?$/.test(raw)) throw new Error('Fiyat doğrulanamadı.');
  const [whole,fraction='']=raw.split('.');
  const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  if (!Number.isSafeInteger(cents) || cents>999999999999) throw new Error('Fiyat aralık dışında.');
  return cents;
}
export function normalizeMobileProduct(value: unknown): ProductDto {
  if (!value || typeof value!=='object') throw new Error('Ürün yanıtı doğrulanamadı.');
  const r=value as Record<string,unknown>;
  const id=String(r.id??r._id??'');
  const cents=mobileMoneyCents(r.price);
  if (!id || typeof r.name!=='string' || !r.name.trim() || r.isActive===false || r.isDeleted===true || cents<=0 || r.stock==null || r.stock==='' || !Number.isFinite(Number(r.stock)) || Number(r.stock)<0) throw new Error('Ürün satışa uygun değil.');
  const sale=r.saleEnabled===true;
  const saleCents=sale?mobileMoneyCents(r.salePrice):cents;
  if (sale && (saleCents<=0 || saleCents>=cents)) throw new Error('Kampanya fiyatı doğrulanamadı.');
  const stringValue=(v:unknown)=>typeof v==='string'?v:undefined;
  return {id,name:r.name,price:cents/100,saleEnabled:sale,salePrice:sale?saleCents/100:undefined,
    barcode:stringValue(r.barcode),brand:stringValue(r.brand),description:stringValue(r.description),
    stock:Number(r.stock),inStock:r.inStock!==false && Number(r.stock)>0,
    category:Array.isArray(r.category)?r.category.filter((x):x is string=>typeof x==='string'):typeof r.category==='string'?[r.category]:[],
    imagePath:stringValue(r.imagePath),image:stringValue(r.image??r.imageUrl),imageUrl:stringValue(r.imageUrl),
    isCampaign:r.isCampaign===true && sale,isDiscounted:sale};
}
export function canOrderQuantity(product: Pick<ProductDto,'stock'|'inStock'>,quantity:number):boolean {
  return Number.isInteger(quantity) && quantity>0 && quantity<=99 && product.inStock && Number.isFinite(product.stock) && product.stock>=quantity;
}
export function receivedOrderID(value:unknown):string {
  const r=value as {id?:unknown;orderId?:unknown}|null;
  const id=r?.orderId??r?.id;
  if (typeof id!=='string' || !id.trim()) throw new Error('Sipariş numarası alınamadı. Aynı bilgilerle tekrar deneyin.');
  return id;
}
export function resolveProductImage(path:string|undefined,origin:string):string {
  const trimmed=(path??'').trim();
  if (!trimmed || /^(?:javascript:|data:|\/\/)/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const clean=trimmed.replace(/^\/+/, '');
  const base=origin.replace(/\/+$/, '');
  if (clean.startsWith('public/') || clean.startsWith('api/')) return base+'/'+clean;
  return base+'/public/'+clean;
}
export type AttemptStorage={getItem:(key:string)=>Promise<string|null>;setItem:(key:string,value:string)=>Promise<unknown>;removeItem?:(key:string)=>Promise<unknown>};
export async function existingMobileAttempt(hash:string,storage:AttemptStorage):Promise<string|undefined> {
  const raw=await storage.getItem(MOBILE_ATTEMPT_KEY);if (!raw) return undefined;
  let attempt:{hash?:string;key?:string};
  try {
    attempt=JSON.parse(raw) as {hash?:string;key?:string};
  } catch {
    if (storage.removeItem) await storage.removeItem(MOBILE_ATTEMPT_KEY);
    return undefined;
  }
  if (!attempt || typeof attempt.key!=='string' || !attempt.key) {
    if (storage.removeItem) await storage.removeItem(MOBILE_ATTEMPT_KEY);
    return undefined;
  }
  if (attempt.hash!==hash) throw new Error('Önceki siparişin sonucu kesinleşmedi. Önce aynı bilgilerle tekrar deneyin.');
  return attempt.key;
}
export async function retainedAttemptKey(hash:string,storage:AttemptStorage,uuid:()=>string):Promise<string>{
  const existing=await existingMobileAttempt(hash,storage);if(existing)return existing;
  const key=uuid();await storage.setItem(MOBILE_ATTEMPT_KEY,JSON.stringify({hash,key}));return key;
}
const TERMINAL_409_CODES = new Set(['PRICE_CHANGED','INSUFFICIENT_STOCK','IDEMPOTENCY_CONFLICT','ORDER_CANCELLED']);
export function shouldClearAttemptOnError(status:number,code?:string):boolean {
  if ([400,401,403,404,422].includes(status)) return true;
  if (status===409 && code && TERMINAL_409_CODES.has(code)) return true;
  return false;
}
