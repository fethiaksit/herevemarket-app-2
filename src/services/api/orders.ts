import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { apiFetch, ApiFetchError } from "./client";
import { getProductById } from "./products";
import { AuthOrderPayload, GuestOrderPayload } from "../../types";
import { canOrderQuantity, existingMobileAttempt, MOBILE_ATTEMPT_KEY, mobileMoneyCents, receivedOrderID, retainedAttemptKey, shouldClearAttemptOnError } from "../../utils/centralCatalog";
import { getEffectivePrice } from "../../utils/getEffectivePrice";
import appConfig from "../../../app.json";

let inFlight = false;

export function submitGuestOrder(payload: GuestOrderPayload) {
  return submitOrder(payload, null);
}

export async function submitOrder(payload: AuthOrderPayload | GuestOrderPayload, accessToken?: string | null): Promise<{id:string}> {
  if (inFlight) throw new ApiFetchError(429, "Sipariş gönderiliyor.");
  inFlight = true;
  try {
    if (!payload.items.length || payload.items.length > 100) throw new Error("Sepet doğrulanamadı.");
    const clean = {
      source: "MOBILE",
      items: payload.items.map(item => ({ productId: String(item.productId).trim(), quantity: item.quantity, name: item.name, price: item.price })),
      totalPrice: payload.items.reduce((sum,item) => sum + mobileMoneyCents(item.price) * item.quantity, 0) / 100,
      customer: {
        title: payload.customer.title.trim(), detail: payload.customer.detail.trim(), note: payload.customer.note?.trim() || "",
        fullName: payload.customer.fullName?.trim(), phone: payload.customer.phone?.trim(), email: payload.customer.email?.trim(),
      },
      paymentMethod: typeof payload.paymentMethod === "string" ? payload.paymentMethod : { id: payload.paymentMethod.id, label: payload.paymentMethod.label },
    };
    const canonical = JSON.stringify({source:clean.source,items:clean.items.map(({productId,quantity})=>({productId,quantity})).sort((a,b)=>a.productId.localeCompare(b.productId)),customer:clean.customer,paymentMethod:typeof clean.paymentMethod==='string'?clean.paymentMethod:clean.paymentMethod.id});
    const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, canonical);
    const pending = await existingMobileAttempt(hash, AsyncStorage);
    if (!pending) {
      for (let offset=0;offset<clean.items.length;offset+=4) {
        const verified = await Promise.all(clean.items.slice(offset,offset+4).map(async item => {
          const product = await getProductById(item.productId);
          if (!canOrderQuantity(product,item.quantity)) throw new Error("Ürün stoğu değişti. Sepetinizi güncelleyin.");
          if (mobileMoneyCents(getEffectivePrice(product))!==mobileMoneyCents(item.price)) throw new Error("Ürün fiyatı değişti. Sepetinizi güncelleyin.");
          return {...item,productId:product.id,name:product.name,price:getEffectivePrice(product)};
        }));
        clean.items.splice(offset,verified.length,...verified);
      }
    }
    const key = pending || await retainedAttemptKey(hash, AsyncStorage, () => Crypto.randomUUID());
    try {
      const result = await apiFetch<unknown>("/orders", {
        method:"POST",
        accessToken,
        headers:{
          "Content-Type":"application/json",
          "Idempotency-Key":key,
          "X-Order-Source":"MOBILE",
          "X-Client-Platform":"MOBILE",
          "X-App-Version": appConfig.expo.version,
          "X-Client-Capabilities": "idempotency-v1,abs-img-v1",
        },
        body:JSON.stringify(clean),
      });
      if (result && typeof result === 'object' && (result as {status?:string}).status === 'cancelled') {
        await AsyncStorage.removeItem(MOBILE_ATTEMPT_KEY);
        throw new ApiFetchError(409, "Önceki sipariş iptal edilmiş. Yeni sipariş için yeniden onaylayın.", {code:"ORDER_CANCELLED"});
      }
      const id = receivedOrderID(result);
      await AsyncStorage.removeItem(MOBILE_ATTEMPT_KEY);
      return {id};
    } catch(error) {
      if(error instanceof ApiFetchError && shouldClearAttemptOnError(error.status, String((error.data as {code?:string})?.code ?? ""))) await AsyncStorage.removeItem(MOBILE_ATTEMPT_KEY);
      throw error;
    }
  } finally { inFlight=false; }
}
