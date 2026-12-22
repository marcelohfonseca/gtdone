# Operação do GTDone

Guia para rodar o GTDone numa máquina própria, acessível só pela VPN.

## 1. Instalação

```sh
sudo useradd --system --home /var/lib/gtdone --shell /usr/sbin/nologin gtdone
sudo install -d -o gtdone -g gtdone -m 700 /var/lib/gtdone
sudo mkdir -p /opt/gtdone /etc/gtdone
# na máquina de build: npm ci && npm run build; copie build/, package.json e package-lock.json para /opt/gtdone
sudo sh -c 'cd /opt/gtdone && npm ci --omit=dev'
sudo install -m 600 deploy/gtdone.env.example /etc/gtdone/gtdone.env   # edite os valores
sudo install -m 644 deploy/gtdone.service /etc/systemd/system/gtdone.service
sudo systemctl daemon-reload && sudo systemctl enable --now gtdone
```

O serviço reinicia sozinho (`Restart=always`) e sobe no boot. Requer Node 24 (`node:sqlite`).

## 2. VPN e HTTPS

1. Configure a VPN (ex.: WireGuard) e anote o IP da máquina na interface da VPN (ex.: `10.8.0.1`).
2. Mantenha o app em `HOST=127.0.0.1` e exponha só o proxy HTTPS nesse IP. Bloqueie a porta pública no firewall (`ufw allow in on wg0 to any port 443`; sem regra para a interface pública).
3. Use `deploy/Caddyfile` (certificado interno; instale a CA do Caddy nos dispositivos) ou outro proxy com certificado válido.
4. Defina `ORIGIN=https://<endereço>` no `.env`. Com isso o cookie de sessão sai com `Secure`. Sem proxy, `GTDONE_COOKIE_SECURE=1` força o atributo.
   Se algum POST de formulário falhar com **403** logo depois de colocar o proxy, o `ORIGIN` está errado ou ausente (esquema exato, com `https`): a checagem de origem do SvelteKit (CSRF) compara o header `Origin` do browser com o `ORIGIN`. Alternativa do adapter-node: `PROTOCOL_HEADER=X-Forwarded-Proto` (+ `HOST_HEADER=X-Forwarded-Host`) com o proxy repassando esses cabeçalhos.

As rotas sem sessão são `/login`, `/setup`, `/forgot-password`, `/reset-password` (autenticam por token próprio de uso único, expira em 1 h) e o webhook `/api/inbound-email` (token próprio por cabeçalho, com rate-limit por IP). Se usar captura por email, publique só esse caminho para o serviço de e-mail.

## 3. Segurança de acesso

- Login: 5 falhas em 15 min (por IP e por e-mail) bloqueiam por 15 min, com HTTP 429. O contador fica em memória e zera ao reiniciar.
- **Atrás de reverse proxy, todos os requests chegam com o IP do próprio proxy (ex.: `127.0.0.1`)**, então o rate-limit do login e do webhook enxerga um único cliente. Para o rate-limit ver o cliente real, configure no env do adapter-node `ADDRESS_HEADER=X-Forwarded-For` (junto com `PROTOCOL_HEADER`/`HOST_HEADER`, conforme a seção 2), confiando apenas no próprio proxy como fonte desse cabeçalho — qualquer um que alcance a porta diretamente poderia forjar o IP.
- Redefinição de senha (`/forgot-password` → link por email → `/reset-password`): exige `GTDONE_SMTP_URL`/`GTDONE_MAIL_FROM` em produção; sem SMTP em dev, o link volta na resposta do formulário. Token de uso único, expira em 1 h; o mesmo rate-limit de 5 tentativas/15 min por IP se aplica.
- `/api/inbound-email`: 5 tokens inválidos em 15 min por IP bloqueiam por 15 min (HTTP 429 com `Retry-After`).
- Sessões duram 30 dias; sair (logout) invalida a sessão no servidor e sessões expiradas são removidas a cada login.
- Logs (`journalctl -u gtdone`): uma linha por evento (`login.ok`, `login.failed`, `login.blocked`, `forgot.sent`, `forgot.not-found`, `forgot.blocked`, `forgot.smtp-missing`, `forgot.dev-link`, `forgot.send-failed`, `reset.ok`, `reset.failed`, `reset.blocked`, `backup.ok`, `backup.failed`, `digest.failed`, `request.error`) com IP e rota. Nunca incluem senhas, tokens nem conteúdo de tarefas. Nível em `GTDONE_LOG_LEVEL`.

## 4. Backups

- O app gera um backup ao iniciar e a cada 24 h em `GTDONE_BACKUP_DIR`, mantendo `GTDONE_BACKUP_KEEP`. Cada backup passa por `PRAGMA integrity_check`; se falhar, é descartado e o erro aparece no log.
- Cópia externa: `deploy/backup-offsite.sh usuario@host:/destino` (rsync + verificação de integridade). Agende, por exemplo, diariamente:

```sh
# /etc/cron.d/gtdone-offsite
30 3 * * * gtdone GTDONE_BACKUP_DIR=/var/lib/gtdone/backups /opt/gtdone/deploy/backup-offsite.sh usuario@host:/srv/gtdone-backups
```

O destino deve ser outro dispositivo, com acesso por chave SSH restrita e retenção própria (ex.: snapshots semanais).
Exportações JSON em Preferências › Dados e integrações também servem como cópia lógica.

## 5. Restauração após falha

1. `sudo systemctl stop gtdone`
2. Escolha o backup (`ls /var/lib/gtdone/backups` ou o da cópia externa) e confirme: `node -e "const {DatabaseSync}=require('node:sqlite');console.log(new DatabaseSync('ARQUIVO',{readOnly:true}).prepare('PRAGMA integrity_check').all())"`
3. Guarde o banco atual (`mv gtdone.db gtdone.db.quebrado`, apague também `gtdone.db-wal` e `gtdone.db-shm`) e copie o backup para `GTDONE_DB_PATH`, com dono `gtdone`.
4. `sudo systemctl start gtdone` e confira `journalctl -u gtdone -n 50`.
5. Em máquina nova, repita a seção 1 antes do passo 3. As sessões não são perdidas, mas os backups são do estado do último dia: dados criados depois dele se perdem.

## 6. Docker Compose

O caminho Docker roda o mesmo app com `docker compose` (porta vinculada a `127.0.0.1:3000`, volume `./data-docker`, `restart: unless-stopped` e healthcheck). Subida, atualização e variáveis estão no README (`cp .env.docker.example .env.docker`, incluindo `TZ` e `BODY_SIZE_LIMIT`).

- **Backup:** o contêiner grava em `/data/backups`, que aparece no host como `./data-docker/backups` — o mesmo `VACUUM INTO` + `PRAGMA integrity_check` da seção 4. Para cópia externa, use o `deploy/backup-offsite.sh` com `GTDONE_BACKUP_DIR=./data-docker/backups`.
- **Restauração:** `docker compose down`; guarde o banco atual, remova `gtdone.db-wal` e `gtdone.db-shm`, copie o backup escolhido para `data-docker/gtdone.db`, confirme a integridade (passo 2 da seção 5), `sudo chown 1000:1000 data-docker/gtdone.db` e `docker compose --env-file .env.docker up -d`. As sessões sobrevivem; dados posteriores ao backup se perdem, como na seção 5.
- **Atualização sem perder dados:** `git pull && docker compose --env-file .env.docker up --build -d` — o volume `./data-docker` é preservado e o backup de startup roda antes de qualquer uso.
- **Logs e saúde:** `docker compose logs -f gtdone` (mesmos eventos da seção 3) e `docker compose ps` (healthcheck `wget` contra `/login`).

## 7. Variáveis de ambiente

| Variável | Padrão | Uso |
|---|---|---|
| `GTDONE_DB_PATH` | `data/gtdone.db` | arquivo SQLite |
| `GTDONE_BACKUP_DIR` | `backups` ao lado do banco | pasta de backups |
| `GTDONE_BACKUP_KEEP` | `7` | backups mantidos |
| `GTDONE_LOG_LEVEL` | `info` | `info`, `warn` ou `error` |
| `GTDONE_COOKIE_SECURE` | — | `1` força cookie `Secure` |
| `TZ` | fuso do processo/host | dia civil de "Hoje"/"Atrasadas"; no Docker o padrão é UTC — deixe igual ao seu fuso |
| `ORIGIN`, `HOST`, `PORT`, `BODY_SIZE_LIMIT` | — | adapter-node |
| `GTDONE_SMTP_URL`, `GTDONE_MAIL_FROM` | — | e-mail do Foco e redefinição de senha |
