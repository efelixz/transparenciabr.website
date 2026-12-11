import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";

const OBJECT_STORAGE_MODE = (process.env.OBJECT_STORAGE_MODE || "local").toLowerCase();
const OBJECT_STORAGE_DIR = process.env.OBJECT_STORAGE_DIR || "data/object-storage";
const S3_BUCKET = process.env.S3_BUCKET || process.env.OBJECT_STORAGE_BUCKET || "";
const S3_REGION = process.env.S3_REGION || "us-east-1";
const S3_ENDPOINT = process.env.S3_ENDPOINT || process.env.OBJECT_STORAGE_ENDPOINT || "";
const S3_FORCE_PATH_STYLE = (process.env.S3_FORCE_PATH_STYLE || "true") === "true";
const S3_ACCESS_KEY_ID = process.env.AWS_ACCESS_KEY_ID || process.env.S3_ACCESS_KEY_ID || "";
const S3_SECRET_ACCESS_KEY = process.env.AWS_SECRET_ACCESS_KEY || process.env.S3_SECRET_ACCESS_KEY || "";

let s3Client: S3Client | null = null;
let warnedEphemeralStorage = false;

function warnIfEphemeralInProduction() {
  if (warnedEphemeralStorage || process.env.NODE_ENV !== "production") return;
  warnedEphemeralStorage = true;
  console.warn(
    "[object-store] OBJECT_STORAGE_MODE=local em produção utiliza disco efêmero. Configure OBJECT_STORAGE_MODE=s3 e S3_BUCKET para persistência durável.",
  );
}

function isS3Enabled() {
  return OBJECT_STORAGE_MODE === "s3" && Boolean(S3_BUCKET);
}

function getS3Client() {
  if (!isS3Enabled()) {
    return null;
  }

  if (s3Client) {
    return s3Client;
  }

  s3Client = new S3Client({
    region: S3_REGION,
    endpoint: S3_ENDPOINT || undefined,
    forcePathStyle: S3_FORCE_PATH_STYLE,
    credentials:
      S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY
        ? {
            accessKeyId: S3_ACCESS_KEY_ID,
            secretAccessKey: S3_SECRET_ACCESS_KEY,
          }
        : undefined,
  });

  return s3Client;
}

async function ensureLocalDir(key: string) {
  const filePath = join(OBJECT_STORAGE_DIR, key);
  await mkdir(dirname(filePath), { recursive: true });
  return filePath;
}

function normalizeKey(key: string) {
  if (!key || /[\\:\x00]/.test(key) || key.startsWith("/") || key.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error("Chave de artefato inválida.");
  }
  return key;
}

export async function putObjectArtifact(key: string, body: string | Buffer | Uint8Array, contentType = "application/json") {
  const safeKey = normalizeKey(key);

  if (isS3Enabled()) {
    const current = getS3Client();
    if (!current) {
      throw new Error("Object storage S3 não configurado.");
    }

    await current.send(new PutObjectCommand({ Bucket: S3_BUCKET, Key: safeKey, Body: body, ContentType: contentType }));
    return { key: safeKey, mode: "s3" as const };
  }

  warnIfEphemeralInProduction();
  const filePath = await ensureLocalDir(safeKey);
  await writeFile(filePath, body);
  return { key: safeKey, mode: "local" as const, filePath };
}

export async function putJsonArtifact<T>(key: string, payload: T) {
  return putObjectArtifact(key, JSON.stringify(payload, null, 2), "application/json; charset=utf-8");
}

export async function getObjectArtifact(key: string) {
  const safeKey = normalizeKey(key);

  if (isS3Enabled()) {
    const current = getS3Client();
    if (!current) {
      throw new Error("Object storage S3 não configurado.");
    }

    const response = await current.send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: safeKey }));
    const body = response.Body;
    if (!body) {
      return null;
    }

    const text = await new Response(body as any).text();
    return text;
  }

  const filePath = join(OBJECT_STORAGE_DIR, safeKey);
  if (!existsSync(filePath)) {
    return null;
  }

  return readFile(filePath, "utf8");
}

export async function getJsonArtifact<T>(key: string): Promise<T | null> {
  const raw = await getObjectArtifact(key);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function listArtifactKeys(prefix = "") {
  const safePrefix = normalizeKey(prefix);

  if (isS3Enabled()) {
    const current = getS3Client();
    if (!current) {
      return [];
    }

    const response = await current.send(new ListObjectsV2Command({ Bucket: S3_BUCKET, Prefix: safePrefix }));
    return (response.Contents || []).map((item) => item.Key || "").filter(Boolean);
  }

  const baseDir = join(OBJECT_STORAGE_DIR, safePrefix);
  if (!existsSync(baseDir)) {
    return [];
  }

  return [baseDir];
}

export async function deleteArtifact(key: string) {
  const safeKey = normalizeKey(key);

  if (isS3Enabled()) {
    const current = getS3Client();
    if (!current) {
      return;
    }

    await current.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: safeKey }));
    return;
  }

  const filePath = join(OBJECT_STORAGE_DIR, safeKey);
  if (existsSync(filePath)) {
    await rm(filePath, { force: true });
  }
}

export async function pingObjectStorage() {
  if (isS3Enabled()) {
    const current = getS3Client();
    if (!current) {
      return null;
    }

    await current.send(new ListObjectsV2Command({ Bucket: S3_BUCKET, MaxKeys: 1 }));
    return "ok";
  }

  await mkdir(OBJECT_STORAGE_DIR, { recursive: true });
  return "ok";
}

export function getObjectStorageMode() {
  return OBJECT_STORAGE_MODE;
}
