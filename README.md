# GTDone

O GTDone é um aplicativo pessoal de gestão de tarefas e projetos pelo método **GTD** (Getting Things Done). Ele é feito para rodar na **sua própria máquina** — um servidor caseiro (homelab) ou VPS pessoal, acessível apenas pela sua VPN — com todos os dados guardados num único arquivo SQLite que você possui e faz backup. Conta única, sem nuvem, sem telemetria.

A interface é primariamente em português (inglês disponível nas preferências). Os fluxos seguem a semântica GTD clássica, com marca e identidade visuais próprias.

## O que ele faz

**Captura e organização**

- **Caixa de entrada** para capturar tudo sem classificar; o modo **Processar** (`/process`) conduz o esclarecimento item a item, com atalhos de teclado e o lembrete da regra dos 2 minutos.
- **Entrada rápida** com linguagem natural no próprio campo: `!área`, `@pessoa`, `#contexto`, datas (`amanhã`, `sexta`, `25/12`) e recorrência (`semanal:2`) — sem formulário, sem mouse.
- Listas GTD: **Próximas** (disponíveis agora), **Depois**, **Aguardando** (delegadas, com follow-up automático no dia), **Agendadas** (inacessíveis até a data), **Algum dia** (com categorias próprias), **Referência**, **Diário** e **Lixeira** com restauração.
- **Foco**: estrela o que importa e ganhe uma vista única com vencidos, vencendo hoje e acompanhamentos do dia.

**Estrutura e horizontes**

- **Projetos** com resultado desejado, capa, execução paralela ou sequencial, próxima ação visível e checklist.
- **Objetivos** ligados a projetos e ações, com progresso e níveis acima da pista (áreas e horizontes aparecem na revisão semanal).
- **Áreas, pessoas e contextos** com cores e contagens; a área do projeto é herdada pelas ações, e o filtro global de área acompanha você em todas as listas.

**Visualizações e revisão**

- **Calendário** de prazos e datas de início (semana, mês, 3 dias, Gantt) e **Kanban** por estado.
- **Revisão semanal guiada** (`/review`) por fases GTD, com varredura mental por gatilhos e alertas para projetos travados ou desalinhados.
- **Busca** full-text em títulos e notas.

**Casa dos seus dados**

- No primeiro acesso, escolha entre **itens de exemplo** (o dia a dia de um profissional em uma grande empresa) ou começar do zero.
- Exportação e importação JSON completas nas Preferências.
- **Apagar todos os dados** nas Preferências › Dados: volta o app ao estado inicial, com alerta de backup e cópia de segurança automática antes.
- Backups automáticos do SQLite ao iniciar e a cada 24 h, com verificação de integridade e retenção configurável.
- **PWA instalável** no celular (via VPN), com captura sempre à mão.
- Atalhos de teclado em todo o app; tema, densidade e formato de datas configuráveis.

## Como usar no dia a dia

1. **Primeiro acesso:** abra o app e crie sua conta em `/setup` (conta única — é o seu app).
2. **Capture** tudo na Caixa de entrada, sem pensar em classificação. A entrada rápida interpreta `@pessoa #contexto !área` e datas no próprio texto.
3. **Processe** a entrada com o botão "Processar": esclareça cada item, aplique a regra dos 2 minutos e decida se vira ação (Próximas, Aguardando, Agendadas), projeto, Algum dia, referência ou lixeira.
4. **Faça** a partir de Próximas ou do Foco; marque com estrela o que merece atenção prioritária.
5. **Revise** semanalmente em `/review` — o app aponta projetos sem próxima ação, objetivos sem vínculo e pendências esquecidas.
6. **Concluído** vai para o Diário; o que excluiu fica na Lixeira por 30 dias (configurável) antes de sumir de vez.

## Requisitos

- **Node.js 24+** (o app usa o `node:sqlite` nativo).

## Desenvolvimento

```sh
npm install
npm run dev
```

O banco SQLite padrão é `data/gtdone.db`; sobrescreva o caminho com `GTDONE_DB_PATH`. Testes com `npm test` (Vitest) e verificação de tipos com `npm run check`.

## Produção

O app usa o adapter-node do SvelteKit:

```sh
npm run build
npm start
```

Para implantação de verdade — serviço systemd, VPN/HTTPS com Caddy, rate limiting, logs, backup externo e procedimento de restauração — veja o [docs/OPERACAO.md](docs/OPERACAO.md).

Variáveis principais:

- `GTDONE_DB_PATH`: caminho do banco SQLite (padrão `data/gtdone.db`).
- `GTDONE_BACKUP_DIR` / `GTDONE_BACKUP_KEEP`: pasta e retenção dos backups (padrão: `backups` ao lado do banco, mantendo 7).
- `GTDONE_LOG_LEVEL`: `info` (padrão), `warn` ou `error`.
- `GTDONE_COOKIE_SECURE=1`: força o atributo `Secure` nos cookies (automático quando a URL é https; use `ORIGIN` atrás de um proxy).

Copie os backups para um armazenamento fora da máquina como parte do plano de recuperação — os arquivos de deploy estão em `deploy/`.

## Docker (opcional)

O Docker Compose roda o build de produção e mantém o banco e os backups num volume persistente `./data-docker`:

```sh
cp .env.docker.example .env.docker
mkdir -p data-docker
# O contêiner roda como UID 1000 (`node`); dê permissão de escrita ao diretório montado:
sudo chown -R 1000:1000 data-docker
docker compose --env-file .env.docker up --build -d
```

O `.env.docker` define também o `TZ` do contêiner (o padrão da imagem é UTC) — o "Hoje"/"Atrasadas" do app segue o dia civil desse fuso, então deixe-o igual ao seu (ex.: `America/Sao_Paulo`) — e o `BODY_SIZE_LIMIT`, sem o qual importar exportações maiores que 512 kB falha com 413.

Abra [http://localhost:3000](http://localhost:3000). Para parar, `docker compose down` — os dados em `data-docker` são preservados. Para atualizar, faça pull da revisão desejada e rode o mesmo comando de novo.

A porta publicada fica vinculada a `127.0.0.1` por padrão. Para acesso só pela VPN, mantenha essa vinculação e coloque um proxy HTTPS na frente; defina `ORIGIN` no `.env.docker` com a URL externa (o comando documentado o passa tanto para o build quanto para o contêiner). Não exponha a porta 3000 diretamente para a internet. Faça backup do `data-docker` para outro dispositivo como descrito em [docs/OPERACAO.md](docs/OPERACAO.md#6-docker-compose).

## Integrações (opcionais)

- `GTDONE_SMTP_URL` (ex.: `smtps://usuario:senha@smtp.exemplo.com:465`) e `GTDONE_MAIL_FROM`: habilitam o e-mail periódico do Foco **e o fluxo de redefinição de senha**. As credenciais ficam no ambiente, nunca no banco ou nas exportações. O agendamento é configurado em Preferências › Dados e integrações.
- Redefinição de senha: `/forgot-password` envia por e-mail um link de uso único que expira em 1 hora (`/reset-password` o consome). Sem SMTP configurado, um build de dev devolve o link na resposta do formulário; em produção atrás de VPN, o SMTP é obrigatório.
- Captura por e-mail: gere um token nas Preferências, cadastre remetentes permitidos e configure um serviço de inbound para fazer POST de `{from, subject, text}` em `/api/inbound-email` com `Authorization: Bearer <token>` (campos `From/Subject/TextBody` do Postmark também funcionam). Tentativas com token inválido são limitadas por IP (HTTP 429). Atrás de VPN, exponha só esse caminho para o serviço de e-mail.
- Importar arquivos maiores que 512 kB exige aumentar o `BODY_SIZE_LIMIT` do servidor Node (ex.: `BODY_SIZE_LIMIT=20M npm start`).
