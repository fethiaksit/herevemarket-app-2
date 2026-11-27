import express from "express";
import crypto from "node:crypto";
import { UserAuth } from "../middleware/userAuth.js";
import { addFavorite, listFavorites, mapProductForClient, removeFavorite } from "../services/favorites.js";
import { findUserById } from "../authStore.js";
import { Order } from "../models/order.js";

const router = express.Router();

// --- ADRES YÖNETİMİ ---
router.get("/addresses", UserAuth, async (req, res, next) => {
  try {
    const user = await findUserById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: "Kullanıcı bulunamadı.", error: "USER_NOT_FOUND" });
    }
    const addresses = Array.isArray(user.addresses) ? user.addresses : [];
    return res.json({ addresses });
  } catch (error) {
    return next(error);
  }
});

router.post("/addresses", UserAuth, async (req, res, next) => {
  try {
    const { title, detail, note, isDefault } = req.body || {};

    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ message: "Adres başlığı zorunludur.", error: "VALIDATION_ERROR" });
    }
    if (!detail || typeof detail !== "string" || !detail.trim()) {
      return res.status(400).json({ message: "Adres detayı zorunludur.", error: "VALIDATION_ERROR" });
    }

    const user = await findUserById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: "Kullanıcı bulunamadı.", error: "USER_NOT_FOUND" });
    }

    const newAddress = {
      id: crypto.randomUUID ? crypto.randomUUID() : `addr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      detail: detail.trim(),
      note: typeof note === "string" ? note.trim() : "",
      isDefault: Boolean(isDefault),
    };

    if (!Array.isArray(user.addresses)) {
      user.addresses = [];
    }

    if (newAddress.isDefault) {
      user.addresses.forEach((a) => {
        a.isDefault = false;
      });
    } else if (user.addresses.length === 0) {
      newAddress.isDefault = true;
    }

    user.addresses.push(newAddress);
    if (user.save) {
      await user.save();
    }

    return res.status(201).json(newAddress);
  } catch (error) {
    return next(error);
  }
});

router.put("/addresses/:id", UserAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title, detail, note, isDefault } = req.body || {};

    const user = await findUserById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: "Kullanıcı bulunamadı.", error: "USER_NOT_FOUND" });
    }

    const addresses = Array.isArray(user.addresses) ? user.addresses : [];
    const index = addresses.findIndex((a) => String(a.id) === String(id));
    if (index === -1) {
      return res.status(404).json({ message: "Adres bulunamadı.", error: "ADDRESS_NOT_FOUND" });
    }

    if (title && typeof title === "string") addresses[index].title = title.trim();
    if (detail && typeof detail === "string") addresses[index].detail = detail.trim();
    if (typeof note === "string") addresses[index].note = note.trim();

    if (typeof isDefault === "boolean") {
      addresses[index].isDefault = isDefault;
      if (isDefault) {
        addresses.forEach((a, i) => {
          if (i !== index) a.isDefault = false;
        });
      }
    }

    if (user.save) {
      await user.save();
    }

    return res.json(addresses[index]);
  } catch (error) {
    return next(error);
  }
});

router.delete("/addresses/:id", UserAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await findUserById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: "Kullanıcı bulunamadı.", error: "USER_NOT_FOUND" });
    }

    const addresses = Array.isArray(user.addresses) ? user.addresses : [];
    const index = addresses.findIndex((a) => String(a.id) === String(id));
    if (index === -1) {
      return res.status(404).json({ message: "Adres bulunamadı.", error: "ADDRESS_NOT_FOUND" });
    }

    addresses.splice(index, 1);
    if (user.save) {
      await user.save();
    }

    return res.json({ message: "Adres başarıyla silindi.", success: true });
  } catch (error) {
    return next(error);
  }
});

// --- KULLANICI SİPARİŞLERİ ---
router.get("/orders", UserAuth, async (req, res, next) => {
  try {
    // Strictly isolate orders to the authenticated user's own userId
    const orders = await Order.find({ userId: req.user.userId })
      .sort({ createdAt: -1 })
      .limit(50);
    return res.json({ data: orders });
  } catch (error) {
    return next(error);
  }
});

// --- FAVORİ YÖNETİMİ ---
router.get("/favorites", UserAuth, async (req, res, next) => {
  try {
    const products = await listFavorites(req.user.userId);
    return res.json({ data: products.map(mapProductForClient) });
  } catch (error) {
    return next(error);
  }
});

router.post("/favorites", UserAuth, async (req, res, next) => {
  try {
    const { productId } = req.body ?? {};
    const result = await addFavorite(req.user.userId, productId);

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.status(200).json({ data: result.data.map(mapProductForClient) });
  } catch (error) {
    return next(error);
  }
});

router.delete("/favorites/:productId", UserAuth, async (req, res, next) => {
  try {
    const { productId } = req.params;
    const result = await removeFavorite(req.user.userId, productId);

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message });
    }

    return res.status(200).json({ data: result.data.map(mapProductForClient) });
  } catch (error) {
    return next(error);
  }
});

export default router;
