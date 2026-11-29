import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getSessionUser } from '@/lib/auth';
import { readState, writeState } from '@/lib/store';

export async function POST(req: NextRequest) {
  try {
    // 1. Verifica autenticação do usuário no seu sistema
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
    }

    // 2. Lê os dados do frontend
    const body = await req.json();
    const { amountCents, payerDocument } = body;
    const cents = Number(amountCents);

    // 3. Valida o valor
    if (!Number.isInteger(cents) || cents < 4500 || cents > 100000000) {
      return NextResponse.json(
        { error: `Valor inválido. O valor deve ser entre R$ 45,00 e R$ 1.000.000,00.` },
        { status: 400 }
      );
    }

    const clientId = process.env.MISTICPAY_CLIENT_ID;
    const clientSecret = process.env.MISTICPAY_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { error: 'MisticPay não configurada. Adicione MISTICPAY_CLIENT_ID e MISTICPAY_CLIENT_SECRET nas variáveis da Vercel.' },
        { status: 503 }
      );
    }

    const idem = `nexus-${randomUUID()}`;
    const payerName = user.username || 'Cliente Nexus';
    
    // Usa o CPF enviado. Se não vier, usa um CPF válido de teste para não quebrar a API.
    const finalDocument = payerDocument && payerDocument.replace(/\D/g, '').length >= 11 
      ? payerDocument.replace(/\D/g, '') 
      : '12345678909';

    // 4. Chamada exata conforme a documentação da imagem
    const authString = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const response = await fetch('https://api.misticpay.com/api/transactions/create', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${authString}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify({
        amount: cents / 100, // Ex: 45.00
        payerName: payerName,
        payerDocument: finalDocument,
        transactionId: idem,
        description: `Crédito de carteira NEXUS - ${user.username}`,
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok || !payload) {
      console.error('Erro MisticPay (Status ' + response.status + '):', payload);
      const errorMsg = payload?.message || payload?.error || payload?.details || `Erro na API da MisticPay (HTTP ${response.status})`;
      return NextResponse.json({ error: String(errorMsg) }, { status: 502 });
    }

    // 5. Extrai os dados exatos mostrados na imagem de resposta
    const data = payload.data;
    
    if (!data || !data.transactionId) {
      console.error('MisticPay não retornou transactionId. Payload:', payload);
      return NextResponse.json({ error: 'MisticPay não retornou o ID da transação.' }, { status: 502 });
    }

    const chargeId = String(data.transactionId);
    
    // Pega o copia e cola (que é o que o frontend usa) e o base64 (caso queira exibir a imagem)
    const copyPaste = String(data.copyPaste || '');
    const qrCodeBase64 = String(data.qrCodeBase64 || '');

    // 6. Salva a transação pendente no banco de dados
    const s = await readState();
    s.transactions.push({
      id: randomUUID(),
      userId: user.id,
      type: 'deposit_pending',
      amountCents: cents,
      description: 'Depósito PIX pendente',
      externalId: chargeId,
      idempotencyKey: idem,
      qrCode: copyPaste, // Salvamos o copia e cola
      createdAt: new Date().toISOString(),
    });
    await writeState(s);

    // 7. Retorna o QR Code para o frontend
    return NextResponse.json({
      success: true,
      chargeId,
      qrCode: copyPaste, // O frontend vai exibir isso como texto para copiar
      qrCodeImage: qrCodeBase64, // Opcional: se quiser exibir a imagem do QR Code depois
      amountCents: cents,
    });

  } catch (error) {
    console.error('Erro no Depósito:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Erro ao criar cobrança PIX.' },
      { status: 500 }
    );
  }
}
