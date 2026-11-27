import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { User } from "../models/user.js";
import { Product } from "../models/product.js";
import { Category } from "../models/category.js";
import { APP_ENV, DB_NAME, IS_PROD, IS_STAGING, MONGO_URI, validateEnvironment } from "../config/env.js";

async function runSeed() {
  validateEnvironment();

  if (IS_PROD || IS_STAGING || APP_ENV === "production" || APP_ENV === "staging") {
    console.error("FATAL: Seed command is strictly forbidden in production or staging environment!");
    process.exit(1);
  }

  const allowedDbNames = ["herevemarket_dev", "herevemarket_test"];
  if (!allowedDbNames.includes(DB_NAME)) {
    console.error(`FATAL: Seed command cannot run on database '${DB_NAME}'. Allowed: ${allowedDbNames.join(", ")}`);
    process.exit(1);
  }

  console.log(`[Seed] Connecting to ${DB_NAME} at ${MONGO_URI}...`);
  await mongoose.connect(MONGO_URI, { dbName: DB_NAME });

  console.log("[Seed] Clearing old dev collections...");
  await User.deleteMany({});
  await Product.deleteMany({});
  await Category.deleteMany({});

  console.log("[Seed] Seeding dev users...");
  const devPasswordHash = await bcrypt.hash("DevPass123!", 10);

  const admin = await User.create({
    name: "Admin User",
    email: "admin@herevemarket.com",
    passwordHash: devPasswordHash,
    role: "admin",
    phone: "05551112233",
  });

  const customer = await User.create({
    name: "Örnek Müşteri",
    email: "musteri@herevemarket.com",
    passwordHash: devPasswordHash,
    role: "customer",
    phone: "05559998877",
    addresses: [
      {
        id: "addr-seed-1",
        title: "Ev",
        detail: "Atatürk Mah. Barış Cad. No:10 Daire:4 Kadıköy / İstanbul",
        note: "Zile basmayın, bebek uyuyor.",
        isDefault: true,
      },
    ],
  });

  console.log("[Seed] Seeding categories...");
  await Category.insertMany([
    { name: "Meyve & Sebze", isActive: true },
    { name: "Süt & Kahvaltılık", isActive: true },
    { name: "Temel Gıda", isActive: true },
    { name: "İçecek", isActive: true },
    { name: "Atıştırmalık", isActive: true },
  ]);

  console.log("[Seed] Seeding sample products...");
  await Product.insertMany([
    {
      name: "Doğal Kaynak Suyu 5L",
      price: 45.0,
      saleEnabled: false,
      stock: 50,
      category: ["İçecek"],
      imageUrl: "https://cdn.example.com/su.png",
      isActive: true,
      brand: "Hayat",
      clientId: 1001,
    },
    {
      name: "Tam Yağlı Süt 1L",
      price: 38.5,
      saleEnabled: true,
      salePrice: 32.0,
      stock: 40,
      category: ["Süt & Kahvaltılık", "İçecek"],
      imageUrl: "https://cdn.example.com/sut.png",
      isActive: true,
      brand: "Sütaş",
      clientId: 1002,
    },
    {
      name: "Yerli Muz (kg)",
      price: 75.0,
      saleEnabled: false,
      stock: 25,
      category: ["Meyve & Sebze"],
      imageUrl: "https://cdn.example.com/muz.png",
      isActive: true,
      brand: "Yerli",
      clientId: 1003,
    },
    {
      name: "Kakaolu Fındık Kreması 400g",
      price: 90.0,
      saleEnabled: true,
      salePrice: 79.9,
      stock: 15,
      category: ["Süt & Kahvaltılık", "Atıştırmalık"],
      imageUrl: "https://cdn.example.com/findik.png",
      isActive: true,
      brand: "Nutella",
      clientId: 1004,
    },
  ]);

  console.log("[Seed] Seeding completed successfully!");
  console.log(`[Seed] Admin: admin@herevemarket.com / DevPass123! (ID: ${admin.id})`);
  console.log(`[Seed] Customer: musteri@herevemarket.com / DevPass123! (ID: ${customer.id})`);

  await mongoose.disconnect();
}

runSeed().catch((err) => {
  console.error("[Seed Error]", err);
  process.exit(1);
});
