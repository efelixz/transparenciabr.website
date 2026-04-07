import pg from 'pg';
const { Client } = pg;
const client = new Client({
  connectionString: 'postgresql://postgres:1234567890@127.0.0.1:5432/postgres'
});
async function run() {
  try {
    await client.connect();
    console.log("Connected successfully to PostgreSQL!");
    try {
       await client.query("CREATE DATABASE transbrasil;");
       console.log("Database transbrasil created!");
    } catch(e) {
       if(e.code === '42P04') { // duplicate_database
          console.log("Database transbrasil already exists.");
       } else {
          console.error("Error creating db:", e);
       }
    }
  } catch(e) {
    console.error("Connection failed:", e.message);
  } finally {
    await client.end();
  }
}
run();
