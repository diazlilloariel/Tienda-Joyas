const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const pool = require("./db");

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

const logRequests = (req, res, next) => {
  const time = new Date().toISOString();
  const logLine = `[${time}] ${req.method} ${req.originalUrl}\n`;

  const logPath = path.join(__dirname, "access.log");
  fs.appendFile(logPath, logLine, (err) => {
    if (err) {
      console.error("Error escribiendo log:", err.message);
    }
  });

  console.log(logLine.trim());
  next();
};

app.use(logRequests);

const buildOrderClause = (order_by) => {
  if (!order_by) return "id ASC";

  const [field, direction] = order_by.split("_");

  const validFields = ["id", "nombre", "categoria", "metal", "precio", "stock"];
  const validDirections = ["ASC", "DESC"];

  if (!validFields.includes(field) || !validDirections.includes(direction)) {
    return "id ASC";
  }

  return `${field} ${direction}`;
};

app.get("/joyas", async (req, res) => {
  try {
    let { limits, page, order_by } = req.query;

    const limit = Number(limits) || 10;
    const pageNumber = Number(page) || 1;
    const offset = (pageNumber - 1) * limit;

    const orderClause = buildOrderClause(order_by);

    // Total de joyas para meta
    const { rows: totalRows } = await pool.query(
      "SELECT COUNT(*) AS total FROM inventario"
    );
    const totalJoyas = Number(totalRows[0].total);

    const query = `SELECT * FROM inventario ORDER BY ${orderClause} LIMIT $1 OFFSET $2`;
    const { rows } = await pool.query(query, [limit, offset]);

    // Estructura HATEOAS
    const results = rows.map((joya) => ({
      name: joya.nombre,
      href: `/joyas/${joya.id}`,
    }));

    const response = {
      totalJoyas,
      limit,
      page: pageNumber,
      results,
    };

    res.json(response);
  } catch (error) {
    console.error("Error en GET /joyas:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

app.get("/joyas/filtros", async (req, res) => {
  try {
    const { precio_min, precio_max, categoria, metal } = req.query;

    const filtros = [];
    const values = [];

    if (precio_min) {
      values.push(Number(precio_min));
      filtros.push(`precio >= $${values.length}`);
    }

    if (precio_max) {
      values.push(Number(precio_max));
      filtros.push(`precio <= $${values.length}`);
    }

    if (categoria) {
      values.push(categoria);
      filtros.push(`categoria = $${values.length}`);
    }

    if (metal) {
      values.push(metal);
      filtros.push(`metal = $${values.length}`);
    }

    let query = "SELECT * FROM inventario";
    if (filtros.length > 0) {
      query += " WHERE " + filtros.join(" AND ");
    }

    const { rows } = await pool.query(query, values);

    res.json(rows);
  } catch (error) {
    console.error("Error en GET /joyas/filtros:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor escuchando en http://localhost:${PORT}`);
});
