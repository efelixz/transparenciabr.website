import { RequestHandler } from "express";
import {
  getCurrentElectedOfficeCoverage,
  listCurrentElectedOffices,
} from "../postgres/electedOfficesReadAdapter";

export const getElectedOfficeCoverage: RequestHandler = async (_req, res) => {
  try {
    res.json(await getCurrentElectedOfficeCoverage());
  } catch (error) {
    console.error("Erro ao carregar cobertura de cargos eletivos:", error);
    res.status(500).json({ error: "Erro ao carregar cobertura de cargos eletivos." });
  }
};

export const getCurrentElectedOffices: RequestHandler = async (req, res) => {
  try {
    const officeCode = typeof req.query.officeCode === "string" ? req.query.officeCode : undefined;
    res.json({ items: await listCurrentElectedOffices(officeCode) });
  } catch (error) {
    console.error("Erro ao listar cargos eletivos em exercício:", error);
    res.status(500).json({ error: "Erro ao listar cargos eletivos em exercício." });
  }
};
