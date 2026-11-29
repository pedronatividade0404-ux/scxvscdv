import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { card } = body;

    if (!card) {
      return NextResponse.json({ error: 'Cartão não fornecido.' }, { status: 400 });
    }

    const response = await fetch('https://console.chkr.cc/card', {
      method: 'POST',
      headers: {
        'X-API-Key': process.env.CHKR_API_KEY!,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data: card }),
    });

    const data = await response.json();

    // A API do chkr.cc retorna { code: 1 } em caso de sucesso
    if (data.code !== 1) {
      return NextResponse.json(
        { error: data.message || 'Erro na API do Checker.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      status: data.status, // "Live", "Dead", "Unknown"
      bin: data.card,      // Objeto com bank, type, category, country
      message: data.message,
    });
  } catch (error) {
    console.error('Erro no Checker:', error);
    return NextResponse.json(
      { error: 'Falha ao conectar com a API do Checker.' },
      { status: 500 }
    );
  }
}