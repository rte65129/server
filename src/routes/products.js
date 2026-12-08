import express from "express";
import { Op } from "sequelize";
import { Product, Category } from "../models/index.js";
import { getDiscountPercent, applyDiscount } from "../utils/discount.js";

const router = express.Router();

async function decorate(product) {
  const discountPercent = await getDiscountPercent(product.id);
  const finalPrice = applyDiscount(product.price, discountPercent);
  return {
    ...product.toJSON(),
    discountPercent,
    finalPrice,
  };
}

router.get("/", async (req, res) => {
  try {
    const { search, categoryId, sort } = req.query;
    const where = {};

    if (search) {
      const like = `%${search.trim()}%`;
      where[Op.or] = [
        { name: { [Op.iLike]: like } },
        { description: { [Op.iLike]: like } },
      ];
    }
    if (categoryId) {
      where.categoryId = categoryId;
    }

    let order = [["id", "ASC"]];
    if (sort === "price_asc") order = [["price", "ASC"]];
    if (sort === "price_desc") order = [["price", "DESC"]];

    const products = await Product.findAll({
      where,
      include: [{ model: Category, as: "category" }],
      order,
    });

    res.json(await Promise.all(products.map(decorate)));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id, {
      include: [{ model: Category, as: "category" }],
    });
    if (!product) {
      return res.status(404).json({ error: "Товар не найден" });
    }
    res.json(await decorate(product));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;