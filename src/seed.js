import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { sequelize, Category, User, Product, Order } from "./models/index.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mock = JSON.parse(
  fs.readFileSync(path.join(__dirname, "mockData.json"), "utf-8")
);

const ACTIVE_VARIANT = "variantA";
const dataset = mock[ACTIVE_VARIANT];

function shiftOrdersToPrevMonth(orders) {
  let maxDate = null;
  for (const o of orders) {
    const d = new Date(o.order_date);
    if (!maxDate || d > maxDate) maxDate = d;
  }
  if (!maxDate) return orders;

  const today = new Date();
  const targetPrev = new Date(today.getFullYear(), today.getMonth() - 1, 15);
  const monthsDiff =
    (targetPrev.getFullYear() - maxDate.getFullYear()) * 12 +
    (targetPrev.getMonth() - maxDate.getMonth());

  return orders.map((o) => {
    const d = new Date(o.order_date);
    const shifted = new Date(
      d.getFullYear(),
      d.getMonth() + monthsDiff,
      d.getDate()
    );
    return { ...o, order_date: shifted.toISOString().slice(0, 10) };
  });
}

async function seed() {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ force: true });
    console.log("Tables recreated (force: true)");

    const categoryMap = new Map();
    for (const c of dataset.categories) {
      const [cat] = await Category.findOrCreate({
        where: { name: c.name },
        defaults: { name: c.name },
      });
      categoryMap.set(c.id, cat.id);
    }
    console.log(`Categories: ${categoryMap.size}`);

    const roleMap = { client: "client", manager: "manager", admin: "admin" };
    const userMap = new Map();
    for (const u of dataset.users) {
      const [user] = await User.findOrCreate({
        where: { login: u.login },
        defaults: {
          login: u.login,
          fullName: u.full_name,
          role: roleMap[u.role_code] || "client",
        },
      });
      userMap.set(u.id, user.id);
    }
    console.log(`Users: ${userMap.size}`);

    const productMap = new Map();
    for (const p of dataset.products) {
      const totalStock = p.variants.reduce((s, v) => s + v.quantity, 0);
      const product = await Product.create({
        name: p.name,
        description: p.description,
        price: p.base_price,
        stock: totalStock,
        image: p.image || null,
        categoryId: categoryMap.get(p.category_id),
        manufacturer: p.manufacturer_name,
        composition: p.composition,
        variants: p.variants.map((v) => ({
          size: v.size,
          quantity: v.quantity,
        })),
      });
      productMap.set(p.id, product.id);
    }
    console.log(`Products: ${productMap.size}`);

    const shifted = shiftOrdersToPrevMonth(dataset.orders);
    let count = 0;
    for (const o of shifted) {
      const realUserId = userMap.get(o.user_id);
      if (!realUserId) continue;

      for (const item of o.items) {
        const realProductId = productMap.get(item.product_id);
        if (!realProductId) continue;

        const orderDate = new Date(o.order_date);
        await Order.create(
          {
            userId: realUserId,
            productId: realProductId,
            quantity: item.quantity,
            totalPrice: item.unit_price * item.quantity,
            status: "new",
            size: item.size || null,
            createdAt: orderDate,
            updatedAt: orderDate,
          },
          { silent: true }
        );
        count += 1;
      }
    }
    console.log(`Orders: ${count}`);

    console.log("Seed finished successfully");
    process.exit(0);
  } catch (err) {
    console.error("Seed failed:", err);
    process.exit(1);
  }
}

seed();