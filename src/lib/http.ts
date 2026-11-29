import { NextResponse } from 'next/server';
export function error(message:string,status=400){return NextResponse.json({error:message},{status});}
export function money(cents:number){return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);}
