import express from "express";
import { User } from "../models/index.js";

const router = express.Router();

router.post("/login", async (req, res) => {
  try {
    const { login } = req.body || {};
    if (!login || typeof login !== "string" || !login.trim()) {
      return res.status(400).json({ error: "Поле login обязательно" });
    }
    const user = await User.findOne({ where: { login: login.trim() } });
    if (!user) {
      return res.status(404).json({ error: "Пользователь не найден" });
    }
    res.json({
      id: user.id,
      login: user.login,
      fullName: user.fullName,
      role: user.role,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;