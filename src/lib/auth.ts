import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { readState } from './store';
const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET || 'development-only-change-this-secret-please');
export async function createSession(userId:string) {
  const token = await new SignJWT({sub:userId}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('7d').sign(secret());
  (await cookies()).set('nexus_session',token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:60*60*24*7});
}
export async function getSessionUser() {
  const token = (await cookies()).get('nexus_session')?.value;
  if (!token) return null;
  try { const {payload}=await jwtVerify(token,secret()); const state=await readState(); return state.users.find(u=>u.id===payload.sub) || null; }
  catch { return null; }
}
export async function clearSession(){(await cookies()).delete('nexus_session');}
