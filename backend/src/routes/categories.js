import express from "express";
import mongoose from "mongoose";
import { Category } from "../models/category.js";
import { AdminAuth } from "../middleware/userAuth.js";

const router = express.Router();

export const normalizeCategory = (cat) => ({
  id: cat.id || cat._id?.toString?.() || "",
  name: cat.name || "",
  isActive: cat.isActive !== false,
  createdAt: cat.createdAt?.toISOString?.() || new Date().toISOString(),
});

// GET /categories - Public list
router.get("/", async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ data: [] });
    }
    const categories = await Category.find({ isActive: { $ne: false } }).sort({ createdAt: 1 });
    const normalized = categories.map((c) => normalizeCategory(c.toJSON ? c.toJSON() : c));
    return res.json({ data: normalized });
  } catch (error) {
    return next(error);
  }
});

// Admin-only Category CRUD
router.post("/", AdminAuth, async (req, res, next) => {
  try {
    const { name, isActive = true } = req.body || {};
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ message: "Kategori adı zorunludur.", error: "VALIDATION_ERROR" });
    }

    const category = await Category.create({
      name: name.trim(),
      isActive: Boolean(isActive),
    });

    return res.status(201).json({ data: normalizeCategory(category.toJSON()) });
  } catch (error) {
    return next(error);
  }
});

router.put("/:id", AdminAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, isActive } = req.body || {};

    const updateFields = {};
    if (name && typeof name === "string") updateFields.name = name.trim();
    if (typeof isActive === "boolean") updateFields.isActive = isActive;

    const category = await Category.findByIdAndUpdate(id, updateFields, { new: true });
    if (!category) {
      return res.status(404).json({ message: "Kategori bulunamadı.", error: "CATEGORY_NOT_FOUND" });
    }

    return res.json({ data: normalizeCategory(category.toJSON()) });
  } catch (error) {
    return next(error);
  }
});

router.delete("/:id", AdminAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const category = await Category.findByIdAndUpdate(id, { isActive: false }, { new: true });
    if (!category) {
      return res.status(404).json({ message: "Kategori bulunamadı.", error: "CATEGORY_NOT_FOUND" });
    }

    return res.json({ message: "Kategori silindi.", success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
