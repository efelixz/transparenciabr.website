import "dotenv/config";
import { closePgPool, getPgPool } from "./client";

async function main() {
  const pool = getPgPool();
  const client = await pool.connect();

  try {
    console.log("[cleanup] Limpando avatares para forçar carregamento sob demanda...");
    
    // Delete avatar URLs to force endpoint lookup
    const result = await client.query(
      `UPDATE politicians 
       SET photo_url = NULL, updated_at = now()
       WHERE photo_url ILIKE 'https://ui-avatars.com/%'
         OR photo_url ILIKE 'data:image/svg+xml%'`,
    );

    console.log(`[cleanup] Limpas ${result.rowCount} fotos avatar`);
    console.log("[cleanup] Frontend agora vai chamar /api/politicos/{slug}/foto para carregar fotos reais");
    
  } catch (error) {
    console.error("[cleanup] Erro:", error);
    process.exitCode = 1;
  } finally {
    client.release();
    await closePgPool();
  }
}

main();
