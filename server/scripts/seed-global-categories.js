// scripts/seed-global-categories.js
import mongoose from "mongoose";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../.env") });

import FoodCategory from "../models/FoodCategory.js";

const DEFAULT_CATEGORIES = [
  { name: "North Indian", type: "Food", icon: "🍛", description: "Rich gravies, tandoori breads, aromatic paneer & curries", displayOrder: 1 },
  { name: "South Indian", type: "Food", icon: "🥞", description: "Crispy dosas, fluffy idlis, vada, sambar & chutneys", displayOrder: 2 },
  { name: "Biryani", type: "Food", icon: "🍚", description: "Hyderabadi, Lucknowi, and Dum biryani pots", displayOrder: 3 },
  { name: "Thali", type: "Food", icon: "🍱", description: "Complete wholesome Indian meal platters", displayOrder: 4 },
  { name: "Chinese", type: "Food", icon: "🍜", description: "Noodles, fried rice, Manchurian & spicy Indo-Chinese", displayOrder: 5 },
  { name: "Fast Food", type: "Food", icon: "🍟", description: "Quick bites, fries, hot dogs & loaded combos", displayOrder: 6 },
  { name: "Pizza", type: "Food", icon: "🍕", description: "Woodfired, thin crust & cheesy stuffed crust pizzas", displayOrder: 7 },
  { name: "Burger", type: "Food", icon: "🍔", description: "Juicy patties, crispy buns, cheese slices & dips", displayOrder: 8 },
  { name: "Rolls", type: "Food", icon: "🌯", description: "Kathi rolls, frankies, paneer & egg wraps", displayOrder: 9 },
  { name: "Momos", type: "Food", icon: "🥟", description: "Steamed, fried, tandoori & kurkure momos", displayOrder: 10 },
  { name: "Paratha", type: "Food", icon: "🫓", description: "Stuffed aloo, paneer, gobi parathas with fresh butter & curd", displayOrder: 11 },
  { name: "Breakfast", type: "Food", icon: "🍳", description: "Morning breakfast, poha, upma, sandwiches & toast", displayOrder: 12 },
  { name: "Street Food", type: "Food", icon: "🥘", description: "Chaat, pani puri, pav bhaji & spicy samosas", displayOrder: 13 },
  { name: "Snacks", type: "Food", icon: "🍿", description: "Evening tea-time snacks, pakoras, cutlets & crisps", displayOrder: 14 },
  { name: "Homemade Food", type: "Food", icon: "🍲", description: "Simple ghar ka khana, dal, roti, sabzi & chawal", displayOrder: 15 },
  { name: "Healthy Food", type: "Food", icon: "🥗", description: "Protein salads, oats, fruit bowls & low-calorie diet meals", displayOrder: 16 },
  { name: "Sweets", type: "Dessert", icon: "🍬", description: "Traditional Indian mithai, gulab jamun, rasgulla & barfi", displayOrder: 17 },
  { name: "Desserts", type: "Dessert", icon: "🍮", description: "Puddings, custards, brownies & sweet indulgences", displayOrder: 18 },
  { name: "Cakes", type: "Dessert", icon: "🍰", description: "Fresh bakery cakes, pastries, cupcakes & celebratory bakes", displayOrder: 19 },
  { name: "Ice Cream", type: "Dessert", icon: "🍦", description: "Sundae scoops, kulfi, gelato & popsicles", displayOrder: 20 },
  { name: "Beverages", type: "Beverage", icon: "🥤", description: "Refreshing soft drinks, mocktails & sodas", displayOrder: 21 },
  { name: "Tea & Coffee", type: "Beverage", icon: "☕", description: "Masala chai, filter coffee, cappuccino & cold brew", displayOrder: 22 },
  { name: "Juices", type: "Beverage", icon: "🧃", description: "Fresh squeezed seasonal fruit juices & detox blends", displayOrder: 23 },
  { name: "Shakes", type: "Beverage", icon: "🥛", description: "Thick milkshakes, oreo shakes & fruit smoothies", displayOrder: 24 },
];

async function seedCategories() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) {
    console.error("❌ MongoDB URI not found in .env");
    process.exit(1);
  }

  try {
    await mongoose.connect(uri);
    console.log("✅ Connected to MongoDB");

    let created = 0;
    let updated = 0;

    for (const cat of DEFAULT_CATEGORIES) {
      const existing = await FoodCategory.findOne({
        name: { $regex: new RegExp(`^${cat.name}$`, "i") },
      });

      if (!existing) {
        await FoodCategory.create({
          ...cat,
          status: "Active",
          isActive: true,
        });
        created++;
        console.log(`➕ Created: ${cat.name} (${cat.type})`);
      } else {
        // Update type and description if missing
        let modified = false;
        if (!existing.type || existing.type !== cat.type) {
          existing.type = cat.type;
          modified = true;
        }
        if (!existing.description) {
          existing.description = cat.description;
          modified = true;
        }
        if (existing.status !== "Active" && existing.isActive !== false) {
          existing.status = "Active";
          modified = true;
        }
        if (modified) {
          await existing.save();
          updated++;
          console.log(`🔄 Updated: ${cat.name}`);
        }
      }
    }

    console.log(`🎉 Seeding complete. Created: ${created}, Updated: ${updated}`);
  } catch (error) {
    console.error("❌ Seeding error:", error);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
}

seedCategories();
