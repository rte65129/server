import express from "express";
import { Order, Product, User, sequelize } from "../models/index.js";
import { requireUser, requireRole } from "../middleware/auth.js";
import { getDiscountPercent, applyDiscount } from "../utils/discount.js";

const router = express.Router();

const ORDER_INCLUDES = [
  { model: Product, as: "product" },
  {
    model: User,
    as: "user",
    attributes: ["id", "login", "fullName", "role"],
  },
];

router.get("/", requireUser, async (req, res) => {
  try {
    const where = {};
    if (req.user.role === "client") {
      where.userId = req.user.id;
    }
    const orders = await Order.findAll({
      where,
      include: ORDER_INCLUDES,
      order: [["createdAt", "DESC"]],
    });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/", requireUser, async (req, res) => {
  const tx = await sequelize.transaction();
  try {
    const { productId, quantity } = req.body || {};
    const qty = Number(quantity);

    if (!productId || !Number.isInteger(qty) || qty < 1) {
      await tx.rollback();
      return res
        .status(400)
        .json({ error: "productId и quantity (целое >= 1) обязательны" });
    }

    const product = await Product.findByPk(productId, {
      transaction: tx,
      lock: tx.LOCK.UPDATE,
    });
    if (!product) {
      await tx.rollback();
      return res.status(400).json({ error: "Товар не найден" });
    }
    if (product.stock < qty) {
      await tx.rollback();
      return res
        .status(400)
        .json({ error: `Недостаточно остатка (доступно ${product.stock})` });
    }

    const discountPercent = await getDiscountPercent(product.id);
    const unitPrice = applyDiscount(product.price, discountPercent);
    const totalPrice = unitPrice * qty;

    product.stock -= qty;
    await product.save({ transaction: tx });

    const order = await Order.create(
      {
        userId: req.user.id,
        productId: product.id,
        quantity: qty,
        totalPrice,
        status: "new",
      },
      { transaction: tx }
    );

    await tx.commit();

    const fresh = await Order.findByPk(order.id, { include: ORDER_INCLUDES });
    res.status(201).json(fresh);
  } catch (err) {
    await tx.rollback();
    res.status(500).json({ error: err.message });
  }
});

router.patch("/:id", requireUser, async (req, res) => {
  const tx = await sequelize.transaction();
  try {
    const { status } = req.body || {};
    const allowed = ["new", "completed", "cancelled"];
    if (!allowed.includes(status)) {
      await tx.rollback();
      return res
        .status(400)
        .json({ error: `status должен быть одним из: ${allowed.join(", ")}` });
    }

    const order = await Order.findByPk(req.params.id, {
      transaction: tx,
      lock: tx.LOCK.UPDATE,
    });
    if (!order) {
      await tx.rollback();
      return res.status(404).json({ error: "Заказ не найден" });
    }

    // Клиент может только отменить свой заказ
    if (req.user.role === "client") {
      if (order.userId !== req.user.id) {
        await tx.rollback();
        return res.status(403).json({ error: "Нет доступа к чужому заказу" });
      }
      if (status !== "cancelled") {
        await tx.rollback();
        return res
          .status(403)
          .json({ error: "Клиент может только отменить заказ" });
      }
    }

    if (order.status === "cancelled" && status === "cancelled") {
      await tx.rollback();
      return res.status(400).json({ error: "Заказ уже отменён" });
    }

    if (status === "cancelled" && order.status !== "cancelled") {
      const product = await Product.findByPk(order.productId, {
        transaction: tx,
        lock: tx.LOCK.UPDATE,
      });
      if (product) {
        product.stock += order.quantity;
        await product.save({ transaction: tx });
      }
    }

    order.status = status;
    await order.save({ transaction: tx });

    await tx.commit();

    const fresh = await Order.findByPk(order.id, { include: ORDER_INCLUDES });
    res.json(fresh);
  } catch (err) {
    await tx.rollback();
    res.status(500).json({ error: err.message });
  }
});

router.delete(
  "/:id",
  requireUser,
  requireRole("admin"),
  async (req, res) => {
    try {
      const order = await Order.findByPk(req.params.id);
      if (!order) {
        return res.status(404).json({ error: "Заказ не найден" });
      }
      // Возвращаем остаток, если заказ ещё не отменён
      if (order.status !== "cancelled") {
        const product = await Product.findByPk(order.productId);
        if (product) {
          product.stock += order.quantity;
          await product.save();
        }
      }
      await order.destroy();
      res.json({ message: "Заказ удалён", id: Number(req.params.id) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);

export default router;