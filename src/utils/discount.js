import { Op } from "sequelize";
import { Order } from "../models/index.js";

export async function getDiscountPercent(productId) {
  const now = new Date();
  const startPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const startCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const count = await Order.count({
    where: {
      productId,
      status: { [Op.ne]: "cancelled" },
      createdAt: { [Op.gte]: startPrevMonth, [Op.lt]: startCurrentMonth },
    },
  });
  return count > 0 ? 0 : 25;
}

export function applyDiscount(price, discountPercent) {
  return Math.round(Number(price) * (1 - discountPercent / 100));
}