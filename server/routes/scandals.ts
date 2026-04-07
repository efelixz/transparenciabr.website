import { RequestHandler } from "express";
import { getScandals, getScandalBySlug } from "../postgres/scandalAdapter";

export const listScandals: RequestHandler = async (req, res) => {
  try {
    const scandals = await getScandals();
    res.json(scandals);
  } catch (error) {
    console.error("Erro ao listar escandalos:", error);
    res.status(500).json({ error: "Erro ao listar escandalos." });
  }
};

export const getScandalDetails: RequestHandler = async (req, res) => {
  try {
    const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : req.params.slug;
    const scandal = await getScandalBySlug(slug);
    if (!scandal) {
      res.status(404).json({ error: "Escandalo nao encontrado." });
      return;
    }
    res.json(scandal);
  } catch (error) {
    console.error("Erro ao carregar detalhes do escandalo:", error);
    res.status(500).json({ error: "Erro ao carregar detalhes do escandalo." });
  }
};
