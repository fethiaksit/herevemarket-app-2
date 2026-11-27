import express from "express";
import mongoose from "mongoose";
import { Product } from "../models/product.js";
import { AdminAuth } from "../middleware/userAuth.js";

const router = express.Router();

export const normalizeProduct = (item) => {
  const id = item.id || item._id?.toString?.() || String(item.clientId || "");

  return {
    id,
    _id: item._id?.toString?.(),
    name: item.name || "Adsız Ürün",
    price: Number(item.price) || 0,
    saleEnabled: Boolean(item.saleEnabled),
    salePrice: item.salePrice == null ? undefined : Number(item.salePrice) || 0,
    brand: item.brand || "",
    barcode: item.barcode || "",
    category: Array.isArray(item.category) ? item.category : item.category ? [item.category] : [],
    image: item.imageUrl || item.image || "",
    imageUrl: item.imageUrl || item.image || "",
    imagePath: item.imagePath || "",
    stock: Number(item.stock) || 0,
    inStock: Number(item.stock) > 0,
    isActive: item.isActive !== false,
    description: item.description || "",
    isCampaign: Boolean(item.saleEnabled || item.isCampaign),
    createdAt: item.createdAt?.toISOString?.() || new Date().toISOString(),
  };
};

const parseSaleFields = (body = {}) => {
  const saleEnabled = Boolean(body.saleEnabled);
  const salePriceRaw = body.salePrice;
  const salePrice = salePriceRaw == null || salePriceRaw === "" ? null : Number(salePriceRaw);

  if (saleEnabled) {
    if (salePrice == null || !Number.isFinite(salePrice) || salePrice <= 0) {
      return { ok: false, message: "İndirimli ürün için 'salePrice' zorunludur ve 0'dan büyük olmalıdır." };
    }
  }

  return { ok: true, saleEnabled, salePrice };
};

// GET /products - Public catalog listing with filtering & pagination
router.get("/", async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    if (mongoose.connection.readyState !== 1) {
      return res.json({
        data: [],
        pagination: { page, limit, total: 0, totalPages: 1 },
      });
    }

    const query = {
      isDeleted: { $ne: true },
      isActive: { $ne: false },
    };

    if (req.query.category && typeof req.query.category === "string") {
      const categoryFilter = req.query.category.trim();
      if (categoryFilter.toLowerCase() === "promo" || categoryFilter.toLowerCase() === "kampanyalı ürünler") {
        query.saleEnabled = true;
      } else {
        query.category = { $regex: new RegExp(`^${categoryFilter}$`, "i") };
      }
    }

    if (req.query.search && typeof req.query.search === "string" && req.query.search.trim()) {
      const searchRegex = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ name: searchRegex }, { brand: searchRegex }, { barcode: searchRegex }];
    }

    const [products, total] = await Promise.all([
      Product.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Product.countDocuments(query),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return res.json({
      data: products.map((p) => normalizeProduct(p.toJSON ? p.toJSON() : p)),
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    });
  } catch (error) {
    return next(error);
  }
});

// GET /products/campaign - Public campaign / deal products
router.get("/campaign", async (req, res, next) => {
  try {
    const products = await Product.find({
      isDeleted: { $ne: true },
      isActive: { $ne: false },
      saleEnabled: true,
    })
      .sort({ createdAt: -1 })
      .limit(30);

    return res.json({
      data: products.map((p) => normalizeProduct(p.toJSON ? p.toJSON() : p)),
    });
  } catch (error) {
    return next(error);
  }
});

// GET /products/:id - Public single product
router.get("/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    let product = null;

    if (mongoose.isValidObjectId(id)) {
      product = await Product.findById(id);
    }
    if (!product && Number.isFinite(Number(id))) {
      product = await Product.findOne({ clientId: Number(id) });
    }

    if (!product || product.isDeleted) {
      return res.status(404).json({ message: "Ürün bulunamadı.", error: "PRODUCT_NOT_FOUND" });
    }

    return res.json({ data: normalizeProduct(product.toJSON ? product.toJSON() : product) });
  } catch (error) {
    return next(error);
  }
});

// Admin-only Product CRUD
router.post("/", AdminAuth, async (req, res, next) => {
  try {
    const { name, price, stock = 0, category = [], imageUrl = "", isActive = true, createdAt, brand = "", barcode = "", description = "" } = req.body ?? {};
    const sale = parseSaleFields(req.body ?? {});

    if (!name || typeof price !== "number") {
      return res.status(400).json({ message: "'name' ve 'price' alanları zorunludur." });
    }

    if (!sale.ok) {
      return res.status(400).json({ message: sale.message });
    }

    if (sale.saleEnabled && sale.salePrice >= Number(price)) {
      return res.status(400).json({ message: "'salePrice', 'price' değerinden küçük olmalıdır." });
    }

    const product = await Product.create({
      name: String(name).trim(),
      price: Number(price),
      saleEnabled: sale.saleEnabled,
      salePrice: sale.saleEnabled ? sale.salePrice : null,
      stock: Number(stock),
      category: Array.isArray(category) ? category : [category].filter(Boolean),
      imageUrl: String(imageUrl || ""),
      isActive: Boolean(isActive),
      brand: String(brand || "").trim(),
      barcode: String(barcode || "").trim(),
      description: String(description || "").trim(),
      createdAt: createdAt ? new Date(createdAt) : undefined,
    });

    return res.status(201).json({ data: normalizeProduct(product.toJSON()) });
  } catch (error) {
    return next(error);
  }
});

router.put("/:id", AdminAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, price, stock = 0, category = [], imageUrl = "", isActive = true, brand, barcode, description } = req.body ?? {};
    const sale = parseSaleFields(req.body ?? {});

    if (!name || typeof price !== "number") {
      return res.status(400).json({ message: "'name' ve 'price' alanları zorunludur." });
    }

    if (!sale.ok) {
      return res.status(400).json({ message: sale.message });
    }

    if (sale.saleEnabled && sale.salePrice >= Number(price)) {
      return res.status(400).json({ message: "'salePrice', 'price' değerinden küçük olmalıdır." });
    }

    const updateFields = {
      name: String(name).trim(),
      price: Number(price),
      saleEnabled: sale.saleEnabled,
      salePrice: sale.saleEnabled ? sale.salePrice : null,
      stock: Number(stock),
      category: Array.isArray(category) ? category : [category].filter(Boolean),
      imageUrl: String(imageUrl || ""),
      isActive: Boolean(isActive),
    };

    if (brand !== undefined) updateFields.brand = String(brand).trim();
    if (barcode !== undefined) updateFields.barcode = String(barcode).trim();
    if (description !== undefined) updateFields.description = String(description).trim();

    const updated = await Product.findByIdAndUpdate(id, updateFields, { new: true });

    if (!updated) {
      return res.status(404).json({ message: "Ürün bulunamadı." });
    }

    return res.status(200).json({ data: normalizeProduct(updated.toJSON()) });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", AdminAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const product = await Product.findByIdAndUpdate(id, { isDeleted: true, isActive: false }, { new: true });

    if (!product) {
      return res.status(404).json({ message: "Ürün bulunamadı." });
    }

    return res.json({ message: "Ürün başarıyla silindi.", success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
