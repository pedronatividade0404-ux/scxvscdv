import { get, put } from '@vercel/blob';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';

export type User = { id:string; username:string; passwordHash:string; balanceCents:number; createdAt:string };
export type Transaction = { id:string; userId:string; type:string; amountCents:number; description:string; externalId?:string|null; idempotencyKey?:string|null; qrCode?:string|null; createdAt:string; paidAt?:string };
export type SandboxRun = { id:string; userId:string; reference:string; status:'APPROVED'|'DECLINED'|'UNKNOWN'; feeCents:number; createdAt:string };
export type State = { users:User[]; transactions:Transaction[]; sandboxRuns:SandboxRun[] };
const empty = ():State => ({users:[],transactions:[],sandboxRuns:[]});
const key = 'nexus-panel/state.enc';
function encryptionKey(){const secret=process.env.AUTH_SECRET;if(!secret)throw new Error('AUTH_SECRET é obrigatório para proteger os dados JSON.');return createHash('sha256').update(secret).digest();}
function encrypt(value:string){const iv=randomBytes(12);const cipher=createCipheriv('aes-256-gcm',encryptionKey(),iv);const body=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64');}
function decrypt(value:string){const raw=Buffer.from(value,'base64');if(raw.length<29)throw new Error('Arquivo JSON criptografado inválido.');const decipher=createDecipheriv('aes-256-gcm',encryptionKey(),raw.subarray(0,12));decipher.setAuthTag(raw.subarray(12,28));return Buffer.concat([decipher.update(raw.subarray(28)),decipher.final()]).toString('utf8');}

// Em produção, JSON é persistido como objeto no Vercel Blob. Em desenvolvimento usa ./data/state.json.
export async function readState():Promise<State> {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const result = await get(key, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200) return empty();
    const chunks: Uint8Array[] = [];
    const reader = result.stream.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    const encrypted = Buffer.concat(chunks).toString('utf8');
    return {...empty(), ...(JSON.parse(decrypt(encrypted)) as Partial<State>)};
  }
  if (process.env.NODE_ENV === 'production') throw new Error('BLOB_READ_WRITE_TOKEN não configurado.');
  try { return {...empty(), ...JSON.parse(await fs.readFile(path.join(process.cwd(),'data/state.json'),'utf8'))}; }
  catch { return empty(); }
}
export async function writeState(state:State):Promise<void> {
  const body = JSON.stringify(state, null, 2);
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await put(key, encrypt(body), {access:'private', contentType:'text/plain', addRandomSuffix:false, allowOverwrite:true, cacheControlMaxAge:0});
    return;
  }
  if (process.env.NODE_ENV === 'production') throw new Error('BLOB_READ_WRITE_TOKEN não configurado.');
  const dir = path.join(process.cwd(),'data');
  await fs.mkdir(dir,{recursive:true});
  await fs.writeFile(path.join(dir,'state.json'),body,{mode:0o600});
}
