import { getPgPool } from "./client";

/** Holds a session lock through the job so another app process cannot start the same worker. */
export async function launchTrackedWorker(id: "pncp" | "datajud", work: () => Promise<{ status?: string }>) {
  const client=await getPgPool().connect();
  const key=`worker:${id}`;
  let locked=false;
  try{
    locked=Boolean((await client.query("SELECT pg_try_advisory_lock(hashtext($1)) AS locked",[key])).rows[0].locked);
    if(!locked){client.release();return false;}
    await client.query("UPDATE automation_jobs SET status='processing',progress_percent=0,last_run_at=now(),last_error_message=NULL WHERE id=$1",[id]);
  }catch(error){if(locked)await client.query("SELECT pg_advisory_unlock(hashtext($1))",[key]);client.release();throw error;}
  void work().then(async(report)=>{
    const ok=report.status==="ok";
    await client.query("UPDATE automation_jobs SET status=$2,progress_percent=100,last_success_at=CASE WHEN $3 THEN now() ELSE last_success_at END,last_error_message=$4,success_rate=NULL WHERE id=$1",[id,ok?"online":"error",ok,ok?null:"Coleta parcial; consulte o relatório da fonte."]);
  }).catch(async(error)=>{
    console.error(`[worker:${id}]`,error.message);
    await client.query("UPDATE automation_jobs SET status='error',progress_percent=0,last_error_message=$2,success_rate=NULL WHERE id=$1",[id,error.message]);
  }).finally(async()=>{try{await client.query("SELECT pg_advisory_unlock(hashtext($1))",[key]);}finally{client.release();}}).catch((error)=>console.error(`[worker:${id}] falha ao registrar resultado`,error.message));
  return true;
}
