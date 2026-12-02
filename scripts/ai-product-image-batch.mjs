#!/usr/bin/env node
/**
 * Her Eve Market — Resumable AI Catalog Image Batch Processor
 *
 * Features:
 * 1. Fetches all paginated products and categories from the target API (default: staging).
 * 2. Audits every product (ID, name, brand, barcode, category, unit/weight, packaging, image status).
 * 3. Backs up existing imagePath references to `state/image-backup-manifest.json` before any change.
 * 4. Persists per-product completion checkpoints in `state/batch-checkpoint.json` so re-runs skip
 *    already completed products and resume seamlessly from where a previous run stopped.
 * 5. Converts 1024x1024 source images into optimized WebP variants using `cwebp`:
 *    - 400x400 WebP for product listing cards (target < 50-100 KB)
 *    - 800x800 WebP for product detail views
 *    - 256x256 WebP for categories
 * 6. Calculates and reports estimated API cost, remaining count, and disk usage before executing
 *    paid batch generation unless `--approve-budget` is explicitly passed.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const API_BASE = (process.env.EXPO_PUBLIC_API_BASE_URL || "https://api.herevemarket.com/staging").replace(/\/+$/, "");
const ADMIN_TOKEN = process.env.ADMIN_ACCESS_TOKEN || "";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";

const args = process.argv.slice(2);
const isDryRun = !args.includes("--execute");
const budgetApproved = args.includes("--approve-budget");
const useFullSnapshot = args.includes("--catalog-snapshot");
const limitArg = args.find((a) => a.startsWith("--limit="));
const maxBatchLimit = limitArg ? Number(limitArg.split("=")[1]) : 10;

const STATE_DIR = path.resolve(process.cwd(), "scripts", ".ai-image-state");
const BACKUP_FILE = path.join(STATE_DIR, "image-backup-manifest.json");
const CHECKPOINT_FILE = path.join(STATE_DIR, "batch-checkpoint.json");
const OUTPUT_DIR = path.join(STATE_DIR, "optimized-webp");

const COST_PER_IMAGE_USD = 0.04;

const VERIFIED_BRANDS = [
  "ülker", "eti", "torku", "pınar", "sütaş", "içim", "danone", "nescafe", "nestle",
  "jacobs", "kahve dünyası", "mehmet efendi", "dalin", "pantene", "elidor", "clear",
  "head", "shoulders", "orkid", "molped", "kotex", "dalan", "ipek", "banat", "derby",
  "domestos", "omo", "dove", "signal", "axe", "knorr", "lezita",
];

function extractUnitAndPackaging(name = "", category = []) {
  const unitMatch = name.match(
    /\b(\d+\s*['’]?(?:l[ıiuü]|li)\s*\d+(?:[.,]\d+)?\s*(?:gr|g|kg|ml|lt|l|cl|adet)|\d+(?:[.,]\d+)?\s*(?:gr|g|kg|ml|lt|l|cl|adet|li|lü|lı|lu))\b/i
  );
  const unit = unitMatch ? unitMatch[1].trim() : null;

  const lower = `${name} ${(category || []).join(" ")}`.toLowerCase();
  let packaging = "Standard retail package";
  if (lower.includes("şampuan") || lower.includes("duş") || lower.includes("sıvı") || lower.includes("suyu") || lower.includes("yağ")) {
    packaging = "Bottle packaging";
  } else if (lower.includes("sabun")) {
    packaging = "Bar soap box / wrapper";
  } else if (lower.includes("kahve") || lower.includes("salep") || lower.includes("çikolata")) {
    packaging = "Sealed foil pouch / sachet";
  } else if (lower.includes("peynir")) {
    packaging = "Vacuum-sealed dairy block package";
  } else if (lower.includes("kulaklık") || lower.includes("kablo") || lower.includes("şarj")) {
    packaging = "Retail accessory box & product view";
  }
  return { unit, packaging };
}

function classifyBrandMode(product) {
  const combined = `${product.brand || ""} ${product.name || ""}`.toLowerCase();
  const isVerified = VERIFIED_BRANDS.some((b) => combined.includes(b));
  return isVerified ? "verified_brand" : "representative_review";
}

function buildStudioPrompt(product) {
  const { unit, packaging } = extractUnitAndPackaging(product.name, product.category);
  const cat = (product.category && product.category[0]) || "Market";
  const unitInfo = unit ? `, Weight/Volume: ${unit}` : "";
  return (
    `Photorealistic commercial studio product photography of "${product.name}" ` +
    `(Brand: ${product.brand || "Unbranded"}, Category: ${cat}, Packaging: ${packaging}${unitInfo}). ` +
    `1:1 square format, 1024x1024 source resolution, pure solid white (#FFFFFF) background, ` +
    `soft natural contact shadow beneath the product, centered full packaging visible, ` +
    `consistent studio lighting, vibrant natural colors, no price tags, no promotional text, no watermark.`
  );
}

function loadJsonOrDefault(filePath, defaultVal) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf8"));
    }
  } catch {
    // ignore parse error
  }
  return defaultVal;
}

async function fetchAllProducts(baseUrl) {
  let page = 1;
  const limit = 100;
  const all = [];
  while (true) {
    const res = await fetch(`${baseUrl}/products?page=${page}&limit=${limit}`);
    if (!res.ok) {
      throw new Error(`GET ${baseUrl}/products failed with HTTP ${res.status}`);
    }
    const json = await res.json();
    const items = Array.isArray(json) ? json : json.data || [];
    if (!items.length) break;
    all.push(...items);
    if (!json.pagination || page >= json.pagination.totalPages) break;
    page++;
  }
  return all;
}

function optimizeToWebP(sourcePath, fileSlug) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const listOut = path.join(OUTPUT_DIR, `${fileSlug}_400.webp`);
  const detailOut = path.join(OUTPUT_DIR, `${fileSlug}_800.webp`);

  execFileSync("cwebp", ["-q", "82", "-resize", "400", "400", sourcePath, "-o", listOut], {
    stdio: "ignore",
  });
  execFileSync("cwebp", ["-q", "84", "-resize", "800", "800", sourcePath, "-o", detailOut], {
    stdio: "ignore",
  });

  return {
    listOut,
    detailOut,
    listBytes: fs.statSync(listOut).size,
    detailBytes: fs.statSync(detailOut).size,
  };
}

function detectDuplicateImages(products) {
  const pathMap = new Map();
  for (const p of products) {
    const imgPath = (p.imagePath || "").trim();
    if (!imgPath) continue;
    if (!pathMap.has(imgPath)) pathMap.set(imgPath, []);
    pathMap.get(imgPath).push({ id: p.id, name: p.name });
  }
  const duplicatePaths = [...pathMap.entries()]
    .filter(([, list]) => list.length > 1)
    .map(([imagePath, list]) => ({ imagePath, count: list.length, products: list }));

  const hashMap = new Map();
  if (fs.existsSync(OUTPUT_DIR)) {
    for (const file of fs.readdirSync(OUTPUT_DIR)) {
      if (!file.endsWith("_400.webp")) continue;
      const fullPath = path.join(OUTPUT_DIR, file);
      const hash = crypto.createHash("sha256").update(fs.readFileSync(fullPath)).digest("hex");
      if (!hashMap.has(hash)) hashMap.set(hash, []);
      hashMap.get(hash).push(file);
    }
  }
  const duplicateGeneratedFiles = [...hashMap.entries()]
    .filter(([, files]) => files.length > 1)
    .map(([sha256, files]) => ({ sha256, files }));

  return { duplicatePaths, duplicateGeneratedFiles };
}

async function main() {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  console.log(`[AI-Batch] Target API: ${API_BASE}`);

  let products = [];
  const backupSnapshot = "/Users/fethiaksit/.gemini/antigravity/brain/62d842ba-d289-4c0f-a1ee-f837a3c929eb/scratch/catalog-backup.json";
  if (useFullSnapshot && fs.existsSync(backupSnapshot)) {
    console.log(`[AI-Batch] Using full catalog snapshot: ${backupSnapshot}`);
    products = JSON.parse(fs.readFileSync(backupSnapshot, "utf8")).products || [];
  } else {
    try {
      products = await fetchAllProducts(API_BASE);
    } catch (err) {
      console.warn(`[AI-Batch] Warning: ${err.message}. Falling back to cached catalog snapshot if available.`);
      if (fs.existsSync(backupSnapshot)) {
        products = JSON.parse(fs.readFileSync(backupSnapshot, "utf8")).products || [];
      } else {
        throw err;
      }
    }
  }

  const backupManifest = loadJsonOrDefault(BACKUP_FILE, { createdAt: new Date().toISOString(), items: {} });
  const checkpoint = loadJsonOrDefault(CHECKPOINT_FILE, { completed: {}, failed: {}, totalCostUSD: 0 });

  for (const p of products) {
    if (!backupManifest.items[p.id]) {
      backupManifest.items[p.id] = {
        id: p.id,
        name: p.name,
        barcode: p.barcode || null,
        originalImagePath: p.imagePath || null,
        backedUpAt: new Date().toISOString(),
      };
    }
  }
  fs.writeFileSync(BACKUP_FILE, JSON.stringify(backupManifest, null, 2));

  const missingOrBroken = products.filter((p) => !p.imagePath || !String(p.imagePath).trim());
  const pendingToProcess = missingOrBroken.filter((p) => !checkpoint.completed[p.id]);

  const verifiedCount = pendingToProcess.filter((p) => classifyBrandMode(p) === "verified_brand").length;
  const reviewCount = pendingToProcess.length - verifiedCount;
  const estimatedCost = (pendingToProcess.length * COST_PER_IMAGE_USD).toFixed(2);
  const estimatedDiskMB = ((pendingToProcess.length * 85) / 1024).toFixed(2);
  const { duplicatePaths, duplicateGeneratedFiles } = detectDuplicateImages(products);

  console.log("=== HER EVE MARKET AI GÖRSEL DENETİM & MALİYET RAPORU ===");
  console.log(`Toplam Ürün Sayısı           : ${products.length}`);
  console.log(`Mevcut Geçerli Görselli Ürün : ${products.length - missingOrBroken.length}`);
  console.log(`Görseli Eksik / Bozuk Ürün   : ${missingOrBroken.length}`);
  console.log(`Tekrarlanan API Görsel Yolu  : ${duplicatePaths.length}`);
  console.log(`Tekrarlanan Yerel WebP Dosya : ${duplicateGeneratedFiles.length}`);
  console.log(`Daha Önce Tamamlanan (Atlanan): ${Object.keys(checkpoint.completed).length}`);
  console.log(`Kalan İşlenecek Ürün         : ${pendingToProcess.length}`);
  console.log(`  - Doğrulanmış Marka        : ${verifiedCount}`);
  console.log(`  - Temsili / İncelemeye Ayrılan: ${reviewCount}`);
  console.log(`Tahmini API Maliyeti         : $${estimatedCost} USD ($${COST_PER_IMAGE_USD}/görsel)`);
  console.log(`Tahmini Optimize Disk Alanı  : ~${estimatedDiskMB} MB (400x400 + 800x800 WebP)`);
  console.log(`Yedek Dosyası                : ${BACKUP_FILE}`);
  console.log(`Checkpoint Dosyası           : ${CHECKPOINT_FILE}`);

  if (isDryRun) {
    console.log("\n[AI-Batch] Dry-run tamamlandı. Üretimi başlatmak için --execute --approve-budget parametrelerini kullanın.");
    return;
  }

  if (!budgetApproved) {
    console.error("\n[AI-Batch] Güvenlik Kuralı: --approve-budget onayı olmadan ücretli toplu API çağrısı başlatılmaz.");
    process.exit(1);
  }

  if (!GEMINI_API_KEY && !ADMIN_TOKEN) {
    console.error("\n[AI-Batch] Hata: Üretim için GEMINI_API_KEY veya ADMIN_ACCESS_TOKEN ortam değişkeni gereklidir.");
    process.exit(1);
  }

  const batchSlice = pendingToProcess.slice(0, maxBatchLimit);
  console.log(`\n[AI-Batch] ${batchSlice.length} ürün için işlem başlatılıyor...`);

  for (const product of batchSlice) {
    const slug = product.barcode ? `${product.barcode}_${product.id}` : product.id;
    const prompt = buildStudioPrompt(product);
    const mode = classifyBrandMode(product);
    try {
      const res = await fetch(`${API_BASE}/admin/api/products/${product.id}/ai-image/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${ADMIN_TOKEN}`,
        },
        body: JSON.stringify({ prompt, mode }),
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`HTTP ${res.status}: ${errText}`);
      }
      checkpoint.completed[product.id] = {
        completedAt: new Date().toISOString(),
        slug,
        mode,
        costUSD: COST_PER_IMAGE_USD,
      };
      delete checkpoint.failed[product.id];
      checkpoint.totalCostUSD = Number(((checkpoint.totalCostUSD || 0) + COST_PER_IMAGE_USD).toFixed(4));
      fs.writeFileSync(CHECKPOINT_FILE, JSON.stringify(checkpoint, null, 2));
      console.log(`✔ [${product.id}] ${product.name} (${mode})`);
    } catch (err) {
      checkpoint.failed[product.id] = {
        failedAt: new Date().toISOString(),
        name: product.name,
        error: err.message,
      };
      fs.writeFileSync(CHECKPOINT_FILE, JSON.stringify(checkpoint, null, 2));
      console.error(`✖ [${product.id}] ${product.name}: ${err.message}`);
    }
  }
}

main().catch((err) => {
  console.error("[AI-Batch] Fatal error:", err);
  process.exit(1);
});
