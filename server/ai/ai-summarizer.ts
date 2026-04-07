import { GoogleGenerativeAI } from "@google/generative-ai";
import { getPgPool } from "../postgres/client";

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY || "");

export class AISummarizer {
  /**
   * Gera um resumo humano e imparcial para um político baseado em seus dados reais.
   */
  async summarizePolitician(slug: string): Promise<string | null> {
    const pool = getPgPool();
    
    // 1. Coletar todos os dados brutos que alimentam a IA
    const politicianResult = await pool.query(`
      SELECT full_name, office_title, party_sigla, state_sigla, biography, 
             (SELECT COUNT(*) FROM politician_legal_events WHERE politician_id = p.id AND event_type = 'PROCESSO') as processos_count,
             (SELECT COUNT(*) FROM politician_legal_events WHERE politician_id = p.id AND event_type = 'CONTRATO') as contratos_count
      FROM politicians p 
      WHERE slug = $1
    `, [slug]);

    const p = politicianResult.rows[0];
    if (!p) return null;

    // 2. Coletar detalhes dos eventos legais para contexto
    const eventsResult = await pool.query(`
      SELECT event_type, summary, court_name, status 
      FROM politician_legal_events 
      WHERE politician_id = (SELECT id FROM politicians WHERE slug = $1)
      LIMIT 10
    `, [slug]);

    const eventsText = eventsResult.rows.map(e => `- [${e.event_type}] ${e.summary} (${e.court_name})`).join('\n');

    // 3. Prompt para o Gemini
    const prompt = `
      Você é um assistente de transparência política especializado em dados públicos brasileiros.
      Sua tarefa é gerar um resumo EXTREMAMENTE IMPARCIAL, DIRETO e INFORMATIVO sobre o político abaixo.
      
      DADOS DO POLÍTICO:
      - Nome: ${p.full_name}
      - Cargo: ${p.office_title}
      - Partido: ${p.party_sigla} - ${p.state_sigla}
      - Biografia: ${p.biography || 'Não informada'}
      
      REGISTROS DE INTEGRIDADE (DataJud/PNCP):
      ${eventsText || 'Nenhum registro judicial ou de contrato público identificado até o momento.'}
      
      REGRAS:
      1. Use um tom jornalístico e neutro.
      2. Não emita opiniões, apenas relate fatos.
      3. Se houver processos, cite o número total e o status principal.
      4. Se houver contratos públicos, mencione a existência.
      5. Máximo de 4-5 linhas (aprox. 100 palavras).
      6. Se não houver dados de integridade, foque na atuação parlamentar básica.
      
      RESUMO:
    `;

    try {
      const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
      const result = await model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();
      
      // 4. Salvar o resumo gerado na tabela politicians
      await pool.query(`
        UPDATE politicians 
        SET detail_json = jsonb_set(COALESCE(detail_json, '{}'::jsonb), '{ai_summary}', $1::jsonb),
            updated_at = NOW()
        WHERE slug = $2
      `, [JSON.stringify(text.trim()), slug]);

      return text.trim();
    } catch (error) {
      console.error("[ai-summarizer] Erro Gemini resumir politico:", error);
      return null;
    }
  }

  /**
   * Analisa e resume as conexões entre um político, empresas e escândalos.
   */
  async summarizeConnections(slug: string): Promise<string | null> {
    const pool = getPgPool();
    
    // Buscar político e seus eventos de risco (DataJud/PNCP)
    const dataResult = await pool.query(`
      SELECT p.full_name, p.party_sigla,
             (SELECT jsonb_agg(le.*) FROM politician_legal_events le WHERE le.politician_id = p.id) as events
      FROM politicians p 
      WHERE slug = $1
    `, [slug]);

    const p = dataResult.rows[0];
    if (!p) return null;

    const events = p.events || [];
    const eventsText = events.map((e: any) => `- [${e.event_type}] ${e.summary} em ${e.court_name}`).join('\n');

    const prompt = `
      Analise as conexões do político ${p.full_name} (${p.party_sigla}) com base nos registros abaixo:
      
      REGISTROS DE INTEGRIDADE:
      ${eventsText || 'Nenhum registro encontrado.'}
      
      TAREFA:
      Identifique se existe algum padrão de conexão (ex: múltiplos contratos com o mesmo órgão, vários processos no mesmo tribunal, relação com empresas citadas).
      Gere um "Relatório de Ligações" em 2 frases curtas. 
      Seja 100% técnico e evite juízo de valor. Se não houver nada, diga que não foram identificados vínculos suspeitos.
      
      RELATÓRIO:
    `;

    try {
      const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
      const result = await model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();

      // Salvar na tabela politicians em um campo específico de conexões
      await pool.query(`
        UPDATE politicians 
        SET detail_json = jsonb_set(COALESCE(detail_json, '{}'::jsonb), '{ai_connections_report}', $1::jsonb),
            updated_at = NOW()
        WHERE slug = $2
      `, [JSON.stringify(text.trim()), slug]);

      return text.trim();
    } catch (error) {
      console.error("[ai-summarizer] Erro Gemini resumo conexões:", error);
      return null;
    }
  }
}

export const aiSummarizer = new AISummarizer();
