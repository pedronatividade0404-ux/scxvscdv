import {readFile} from 'node:fs/promises';
import {createHash,createCipheriv,randomBytes} from 'node:crypto';
import {put} from '@vercel/blob';
const dir=process.env.LEGACY_DATA_DIR;
if(!dir) throw new Error('Defina LEGACY_DATA_DIR apontando para a pasta data/ do projeto PHP antigo.');
if(!process.env.AUTH_SECRET) throw new Error('AUTH_SECRET é obrigatório.');
if(!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('BLOB_READ_WRITE_TOKEN é obrigatório para importar diretamente para Vercel Blob.');
async function read(name){try{return JSON.parse(await readFile(`${dir}/${name}`,'utf8'));}catch{return [];}}
const [oldUsers,oldTransactions,oldRuns]=await Promise.all([read('users.json'),read('transactions.json'),read('sandbox_runs.json')]);
const state={
 users:oldUsers.map(u=>({id:u.id,username:u.username,passwordHash:u.password_hash,balanceCents:Number(u.balance_cents||0),createdAt:u.created_at})),
 // Mantém o saldo já existente, mas não importa histórico de operações do módulo de validação de cartões removido.
 transactions:oldTransactions.filter(t=>t.type!=='card_check').map(t=>({id:t.id,userId:t.user_id,type:t.type,amountCents:Number(t.amount_cents||0),description:t.description,externalId:t.external_id??null,idempotencyKey:t.idempotency_key??null,qrCode:t.qr_code??null,createdAt:t.created_at,paidAt:t.paid_at})),
 sandboxRuns:oldRuns.map(r=>({id:r.id,userId:r.user_id,reference:r.reference,status:r.status,feeCents:Number(r.fee_cents||0),createdAt:r.created_at}))
};
const key=createHash('sha256').update(process.env.AUTH_SECRET).digest();const iv=randomBytes(12);const cipher=createCipheriv('aes-256-gcm',key,iv);const body=Buffer.concat([cipher.update(JSON.stringify(state,null,2),'utf8'),cipher.final()]);const encrypted=Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64');
await put('nexus-panel/state.enc',encrypted,{access:'public',contentType:'text/plain',addRandomSuffix:false,allowOverwrite:true,cacheControlMaxAge:0});
console.log(`Importação concluída: ${state.users.length} usuário(s), ${state.transactions.length} transação(ões) não relacionadas ao módulo removido e ${state.sandboxRuns.length} simulação(ões).`);
