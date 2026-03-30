import { RequestHandler } from "express";
import { legislativeRepository } from "../legislative/legislativeRepository";

function parseBoolean(value: unknown) {
  return value === "true" || value === true;
}

export const getLegislativeItems: RequestHandler = async (req, res) => {
  try {
    const payload = await legislativeRepository.list({
      search: String(req.query.search || ""),
      house: req.query.house ? String(req.query.house) : undefined,
      type: req.query.type ? String(req.query.type) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      organ: req.query.organ ? String(req.query.organ) : undefined,
      votedRecently: parseBoolean(req.query.votedRecently),
      updatedRecently: parseBoolean(req.query.updatedRecently),
      approved: parseBoolean(req.query.approved),
      rejected: parseBoolean(req.query.rejected),
      author: req.query.author ? String(req.query.author) : undefined,
      sort: req.query.sort ? String(req.query.sort) : undefined,
      page: Number(req.query.page || 1),
      pageSize: Number(req.query.pageSize || 18),
    });
    res.json(payload);
  } catch (error: any) {
    res.status(502).json({
      message: "Falha ao consultar dados legislativos oficiais.",
      detail: error?.message ?? "Erro desconhecido",
    });
  }
};

export const getLegislativeMatter: RequestHandler = async (req, res) => {
  try {
    const payload = await legislativeRepository.getMatter(String(req.params.id));
    if (!payload) {
      return res.status(404).json({
        message: "Matéria não encontrada nas fontes oficiais integradas.",
      });
    }
    res.json(payload);
  } catch (error: any) {
    res.status(502).json({
      message: "Falha ao consultar o detalhe da matéria nas fontes oficiais.",
      detail: error?.message ?? "Erro desconhecido",
    });
  }
};

export const getLegislativeAgenda: RequestHandler = async (req, res) => {
  try {
    const payload = await legislativeRepository.getAgenda({
      house: req.query.house ? String(req.query.house) : undefined,
      dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : undefined,
      dateTo: req.query.dateTo ? String(req.query.dateTo) : undefined,
    });
    res.json(payload);
  } catch (error: any) {
    res.status(502).json({
      message: "Falha ao consultar a agenda legislativa oficial.",
      detail: error?.message ?? "Erro desconhecido",
    });
  }
};
