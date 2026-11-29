# NEXUS PANEL — Next.js / Vercel

Migração do projeto PHP para Next.js + TypeScript, com persistência de documentos JSON criptografados no Vercel Blob.

## Funcionalidades migradas
- Cadastro/login com hash bcrypt e sessão JWT em cookie HttpOnly.
- Dashboard, saldo e resumo de atividade.
- Carteira e histórico de transações.
- Criação de cobrança PIX pela MisticPay (quando credenciais estiverem configuradas).
- Webhook PIX com HMAC-SHA256, janela de 5 minutos e prevenção de reprocessamento básico.
- Sandbox interno com cenários APPROVED, DECLINED e UNKNOWN e referências fictícias.
- Interface responsiva escura, mantendo a identidade visual NEXUS.

## Removido
O endpoint que consultava cartões e classificava respostas LIVE/DEAD não foi migrado. O sandbox preservado é somente uma simulação local, sem cartões ou dados financeiros reais.

## Armazenamento JSON
Em produção, os dados são armazenados como um documento JSON criptografado (AES-256-GCM) no Vercel Blob, em `nexus-panel/state.enc`. A chave é derivada de `AUTH_SECRET`. Em desenvolvimento, o arquivo é `data/state.json`.

**Limitação importante:** um único documento JSON no Blob não oferece transações/locks concorrentes. É adequado apenas para demonstração ou uso de volume muito baixo; duas gravações simultâneas podem sobrescrever alterações. Para carteira com dinheiro real, use banco transacional (Postgres) ou um serviço com operações atômicas. Não trate esta versão como ledger financeiro de produção.

## Importar contas e saldo do PHP antigo
O ZIP antigo contém `data/users.json`, `data/transactions.json` e `data/sandbox_runs.json`. Para preservar as contas, hashes de senha, saldos atuais, transações PIX e simulações, use o script de importação. Ele **não** importa o histórico do módulo de validação de cartões removido, mas preserva o saldo final já registrado na conta.

1. Extraia a pasta `data/` do projeto PHP antigo para uma pasta local.
2. Configure `AUTH_SECRET` e `BLOB_READ_WRITE_TOKEN` no ambiente local (o mesmo `AUTH_SECRET` configurado na Vercel).
3. Defina `LEGACY_DATA_DIR` apontando para essa pasta `data/`.
4. Execute `npm run import:legacy`.

O script grava o documento JSON criptografado diretamente no Blob. Faça backup antes de executar, pois ele substitui o estado atual do NEXUS.

## Rodar localmente
1. Node.js 20.9+.
2. `npm install`
3. Copie `.env.example` para `.env.local` (PowerShell: `Copy-Item .env.example .env.local`).
4. Defina `AUTH_SECRET` com uma chave aleatória forte.
5. `npm run dev` e abra http://localhost:3000.

Sem `BLOB_READ_WRITE_TOKEN`, o modo de desenvolvimento grava `data/state.json` localmente. Em `NODE_ENV=production`, a aplicação falha de forma explícita se o token Blob não estiver definido.

## Deploy Vercel
1. Envie este diretório para um repositório Git.
2. Importe o repositório em https://vercel.com/new.
3. Crie um Blob Store no projeto Vercel (Storage → Blob) e conecte-o ao projeto. Isso disponibiliza `BLOB_READ_WRITE_TOKEN`.
4. Configure `AUTH_SECRET` (use um valor aleatório forte e mantenha-o estável; alterá-lo invalida sessões e impede descriptografar o JSON existente).
5. Para PIX, configure `MISTICPAY_API_BASE`, `MISTICPAY_API_KEY` e `MISTICPAY_WEBHOOK_SECRET`.
6. Configure o webhook no provedor para `https://SEU-DOMINIO/api/webhook/misticpay` com evento `PIX_RECEIVED`.
7. Faça redeploy após salvar variáveis.

## Variáveis
Veja `.env.example`. Não comite `.env.local` ou tokens no Git.

## MisticPay — atenção
O projeto original tinha divergência entre README e implementação quanto ao método de autenticação (Basic vs Bearer) e aos detalhes da API. Esta migração manteve a implementação executável original (`Authorization: Bearer`, `POST /charges`, `amountCents` e `X-Idempotency-Key`) como hipótese de compatibilidade, mas a resposta e assinatura do webhook precisam ser confirmadas com a documentação/conta MisticPay antes de movimentar dinheiro real.

## Segurança / produção
- Configure HTTPS (Vercel faz isso automaticamente).
- Use `AUTH_SECRET` forte e credenciais somente em Environment Variables.
- O conteúdo do Blob é criptografado em repouso pela aplicação; mantenha `AUTH_SECRET` em segredo e faça backup antes de trocá-lo.
- Adicione rate limiting para login/cadastro e proteção contra abuso.
- Não use armazenamento JSON em Blob para saldos reais ou concorrência de usuários. Migre para banco transacional antes de produção financeira.
- O webhook deve ser testado com eventos oficiais e valores em centavos confirmados pelo provedor.
