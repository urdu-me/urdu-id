# Urdu ID — ponto eletrônico com mapa facial vetorial, cerca virtual e hora do servidor

> Um produto da **Urdume — Ateliê de Software**. *Feito à mão. Preço de gente.*

Sistema **multiempresa** de registro de ponto para pequenas e médias empresas. O funcionário bate o ponto pelo
próprio celular (navegador ou PWA instalado na tela inicial): o rosto é mapeado **no aparelho** (68 pontos geométricos
normalizados + assinatura de aparência de 128 números), a localização é conferida contra a **sede vinculada ao
funcionário** (ou qualquer local ativo da empresa, quando ele não tem sede fixa) e o horário oficial é **sempre o do
servidor**. Nenhuma foto ou vídeo sai do celular. O gestor acompanha a equipe, revisa alertas e exporta os registros
em CSV.

> Projeto em validação. Não substitui, por si só, a homologação exigida pela legislação trabalhista
> (Portaria MTP 671/2021 e correlatas). Avalie com o jurídico o RIPD e o contrato com os titulares antes de produção.

## Identidade visual — Urdu ID sobre a paleta da Urdume

O **Urdu ID tem símbolo próprio**: um **U** (de Urdu) em sálvia, com o **ponto** em terracota dentro do arco — o
"ponto" do relógio e o olhar de quem registra a jornada. A base de tinta e a paleta sálvia/papel/terracota mantêm o
parentesco com o ateliê. A **Urdume** aparece como assinatura: o símbolo do urdume (fios verticais em sálvia cruzados
com a trama em papel, de onde escapa o fio em terracota) e a palavra **URDUME** ficam reservados à marca do ateliê
("por Urdume — Ateliê de Software"). No rodapé da landing e no painel lateral das telas de acesso, a assinatura é o
**logotipo completo da Urdume** (`UrdumeLogo` em `src/components/logo.tsx`): símbolo + palavra URDUME + descritor
"ATELIÊ DE SOFTWARE" em Space Mono, nas mesmas proporções do ateliê (símbolo 64×64, palavra a 75% transladada e
descritor centralizado embaixo); em fundo de tinta o conjunto fica em papel e ganha sálvia no hover.

| Token | Cor | Hex | Uso |
| --- | --- | --- | --- |
| Tinta | `--ink` | `#141612` | Fundo escuro, texto e contornos |
| Papel | `--paper` | `#EFECE4` | Superfície clara padrão |
| Papel 2 | `--paper2` | `#E4DFD3` | Superfície clara alternada |
| Sálvia | `--acid` | `#A3B86C` | Destaque principal, botões e selos |
| Sálvia fundo | `--acid-deep` | `#7A9442` | Destaque em texto sobre papel |
| Terracota | `--signal` | `#D96B43` | Acentos, fio e alertas |
| Azul | `--blue` | `#4E67C8` | Apoio e contraste |
| Âmbar | `--amber` | `#D99B38` | Etiquetas e detalhes |

Tipografia: **Syne** (700/800) nos títulos, **Space Grotesk** (400–700) no texto corrido e **Space Mono**
(400/700) em etiquetas, números e dados técnicos. Regras da marca: não distorcer o símbolo do Urdu ID, não trocar a
cor do ponto (sempre terracota), não aplicar sombras coloridas sobre o símbolo e usar o símbolo sozinho abaixo de
32 px de altura (o U e o ponto continuam legíveis até 16 px). O nome do produto aparece como **Urdu ID**, sempre
acompanhado da assinatura **Urdume — Ateliê de Software** quando houver espaço.

## Stack (tudo com plano gratuito / código aberto)

| Camada | Tecnologia |
| --- | --- |
| Aplicação | Next.js 16 (App Router, TypeScript estrito, Turbopack) + React 19 |
| Estilo | Tailwind CSS 4 com a identidade visual da **Urdume** (paleta Tinta, Papel, Sálvia, Terracota, Azul e Âmbar em `globals.css`); fontes **Syne** (títulos), **Space Grotesk** (texto) e **Space Mono** (etiquetas) servidas localmente em `src/app/fonts`; ícones `lucide-react` |
| Autenticação | Better Auth (e-mail + senha, sessão em cookie `urdu.session_token`) |
| Banco | PostgreSQL 17 (Docker local; qualquer Postgres gratuito em nuvem serve) + Drizzle ORM |
| Validação | Zod 4 (mensagens em pt-BR) |
| Datas | Luxon (cálculo por fuso horário IANA) |
| Mapa facial | `@vladmandic/face-api` (TensorFlow.js) rodando **no navegador**: 68 landmarks normalizados + descritor de aparência; modelos servidos da própria aplicação (`/models`) |
| Testes | Vitest |

Nenhum serviço pago é necessário para validar: câmera + GPS do celular, Postgres local e hospedagem gratuita
(Vercel Hobby / Fly / Render) ou o próprio computador.

## Como rodar

Pré-requisitos: Node 20+ (testado com Node 24), Docker (ou um PostgreSQL próprio) e um navegador atualizado.

```bash
# 1. Dependências
npm install

# 2. Variáveis de ambiente
cp .env.example .env      # no Windows: Copy-Item .env.example .env
# edite BETTER_AUTH_SECRET (ex.: openssl rand -hex 32)

# 3. Banco de dados
docker compose up -d
npm run db:migrate

# 4. Modelos de reconhecimento facial → public/models (~6,7 MB)
npm run setup

# 5. Desenvolvimento
npm run dev               # http://localhost:3000
```

> A câmera só funciona em `http://localhost` ou em HTTPS. Para testar no celular na rede local use um túnel HTTPS
> (ex.: `cloudflared tunnel --url http://localhost:3000`) ou faça deploy em um provedor com HTTPS.

### Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` / `npm start` | Build e execução em produção |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Testes unitários (Vitest) |
| `npm run setup` | Copia os modelos do `face-api` para `public/models` (idempotente) |
| `npm run db:generate` | Gera nova migração SQL a partir do schema Drizzle |
| `npm run db:migrate` | Aplica as migrações em `./drizzle` |
| `npm run db:studio` | Interface visual do banco (Drizzle Studio) |
| `node scripts/generate-icons.mjs` | Regenera os ícones do PWA a partir do SVG (precisa de `sharp`, já em devDependencies) |

## Primeiros passos no app

1. **Criar conta** em `/cadastro` → você é levado ao `/onboarding`.
2. **Criar empresa** (nome + fuso horário). Você vira o **dono(a)** e cai em `/admin`.
3. **Cadastrar locais** em `/admin/locais`: use “Usar minha localização atual” no local ou informe latitude/longitude
   e o raio da cerca. Dica: GPS de celular varia 10–50 m; para prédios, 80–150 m funcionam bem.
4. **Compartilhar o código** de 8 caracteres (visível em `/admin` e `/admin/funcionarios`).
5. O funcionário **cria a conta**, escolhe “Tenho um código”, informa o código e **cadastra o rosto** em `/rosto`
   (3 capturas + consentimento LGPD). Depois é só usar `/ponto`.
6. **Vincular cada pessoa à sua sede** (empresas com mais de um local): em `/admin/funcionarios` → **Editar** →
   **Sede / local de trabalho**. Quem tem sede fixa só registra dentro da cerca dela; quem fica sem sede fixa pode
   registrar em qualquer local ativo da empresa (o dono e os gestores só têm sede se forem vinculados).
7. No **PWA**: no Chrome/Android, menu → “Instalar aplicativo”; no iPhone (Safari), Compartilhar → “Adicionar à Tela
   de Início”. O ícone abre direto em `/ponto`.

### Perfis

| Papel | Pode |
| --- | --- |
| `owner` (dono) | Tudo do gestor + promover/rebaixar gestores, alterar dados de qualquer não-dono |
| `admin` (gestor) | Gerencia funcionários (exceto dono e outros gestores), locais, configurações, registros e exportação |
| `employee` (funcionário) | Registra o próprio ponto, vê o próprio histórico, cadastra/apaga o próprio rosto |

Hierarquia aplicada no servidor (`PATCH /api/admin/funcionarios/[id]`): ninguém altera o dono; gestor não altera
outro gestor nem papéis; só o dono muda papéis; ninguém desativa a si mesmo. Ao desativar alguém, todas as sessões
abertas são apagadas e o histórico de ponto é preservado. Cada usuário pertence a **uma empresa** no MVP.

### As duas interfaces

O app tem duas áreas com propósitos bem separados, compartilhando o mesmo login:

**1. Área do funcionário (mobile-first — o celular é o dispositivo principal)**
- `/ponto` — registrar o ponto: câmera → enquadramento do rosto → piscada (vivacidade) → GPS → confirmação. É onde o PWA instalado abre.
- `/historico` — espelho de ponto pessoal por mês (navegação entre meses), com marcações de cada dia, horas trabalhadas,
  intervalos, alertas e botão “Imprimir espelho” (salva em PDF pelo navegador).
- `/rosto` — consentimento LGPD, cadastro do próprio rosto (3 capturas) e revogação/exclusão dos dados faciais.

**2. Área de gestão (desktop-first, com sidebar; acessível a dono e gestor)**
- `/admin` — visão geral: equipe ativa e rosto pendente, locais ativos, marcações e alertas de hoje, **quem está
  trabalhando / em intervalo / sem marcação agora**, gráfico dos últimos 7 dias, checklist de primeiros passos, código
  de convite e últimas marcações.
- `/admin/funcionarios` — equipe: buscar/filtrar (por papel e por sede), cargo, setor, matrícula, **sede (local de
  trabalho)**, papel (dono promove/rebaixa), ativar/desativar, redefinir rosto.
- `/admin/locais` — locais de trabalho e cerca virtual (cadastro com GPS atual, raio, editar, ativar, excluir) e
  quantos funcionários estão vinculados a cada local como sede fixa.
- `/admin/registros` — cada marcação com data, hora, funcionário, tipo, local/distância, status, score facial e alertas;
  filtros por período e funcionário; exportação CSV.
- `/admin/relatorios` — fechamento do mês: resumo por funcionário (dias, horas, intervalos, pendências), **espelho de
  ponto dia a dia** de uma pessoa (todos os dias do mês, inclusive os sem marcação), impressão/PDF e CSV por pessoa ou
  de todos.
- `/admin/auditoria` — trilha de auditoria filtrável: quem fez o quê e quando (locais, equipe, papéis, configurações,
  código de convite, biometria), com IP.
- `/admin/configuracoes` — nome, fuso, política da cerca virtual, código de convite (copiar/renovar) e informações de
  LGPD + volume de dados biométricos.

## Como funciona a marcação de ponto

```
Celular (navegador)                                         Servidor (Next.js + Postgres)
─────────────────────                                       ─────────────────────────────
1. Carrega modelos locais (/models) e abre a câmera
2. Enquadra o rosto (detecção + regras de posição)
3. Pede uma piscada (liveness por Eye Aspect Ratio)
4. POST /api/ponto/desafio ───────────────────────────────► assina token HMAC (90 s, uso único, por usuário)
   ◄───────────────────────────────── { challenge }
5. Captura o descritor de 128 números e normaliza
   68 landmarks em mapa geométrico (136 números)
   Obtém GPS (getCurrentPosition)
6. POST /api/ponto { challenge, descriptor, geometry,  ► 7. valida token + nonce, vida, rosto (duas provas:
   liveness, type, location, clientTime }                      descritor ≤ 0,50 E geometria ≤ 0,12 contra até
   ◄───────────────────────────── { record, nextType }        3 modelos), deriva do relógio, cerca virtual,
                                                             duplicidade, limite diário
                                                             8. grava com hora do servidor e hash encadeado
```

Garantias implementadas:

- **Horário oficial**: `recorded_at` é sempre `new Date()` do servidor. O `clientTime` do celular é guardado apenas
  para detectar relógio adulterado (diferença > 120 s → flag `relogio_desajustado`).
- **Rosto sem foto**: nada de imagem sai do aparelho. O cadastro exige 3 capturas consistentes entre si
  (descritor par a par ≤ 0,60 e geometria par a par ≤ 0,16), mapa geométrico válido (68 pontos = 136 números) e
  consentimento explícito. A marcação é aceita quando **as duas provas** ficam dentro do limite — descritor ≤
  **0,50** e geometria normalizada ≤ **0,12** — contra os modelos cadastrados (maior pontuação entre os que passam).
  A geometria é invariante a translação, escala e rotação no plano (olhos no centro, distância entre olhos = 1,
  eixo dos olhos alinhado ao eixo x). Modelos antigos sem geometria caem no modo legado só por descritor.
- **Prova de vivacidade**: piscada com detecção adaptativa (aberto → fechado → aberto). É uma primeira camada,
  adequada para validação; para antifraude mais forte, o próximo passo é liveness no servidor com modelo dedicado.
- **Cerca virtual** (`geofencePolicy` da empresa, Haversine no servidor):
  - `alerta` (padrão): registra mesmo fora da área ou sem GPS, marcando `fora_da_area` / `precisao_baixa`;
  - `bloqueio`: recusa fora da área (`OUTSIDE_GEOFENCE`) e sem localização confiável (`LOCATION_REQUIRED`);
  - `livre`: não valida localização (útil para equipe externa);
  - a precisão informada pelo aparelho é usada como tolerância, limitada a 30 m; leituras com precisão pior que
    300 m são descartadas como não confiáveis;
  - **sede vinculada** (`memberships.work_site_id`): o funcionário com sede fixa só é avaliado contra a cerca dessa
    sede — os demais locais ativos são ignorados e a mensagem de erro cita a distância até ela. Se a sede vinculada
    estiver inativa (ou tiver sido excluída) e a política não for `livre`, o registro é recusado com
    `WORK_SITE_UNAVAILABLE` (409) e a tela `/ponto` avisa antes da captura. Sem vínculo, valem todos os locais ativos;
  - **sem local ativo cadastrado a cerca não é aplicada** (status `sem_local_cadastrado`).
- **Duplicidade e abuso**: mesma pessoa não repete o mesmo tipo de marcação em 60 s (`DUPLICATE_PUNCH`); máximo de
  16 marcações por dia (`DAILY_LIMIT`); limite de requisições por usuário/IP nas rotas sensíveis.
- **Integridade**: cada registro guarda `prev_hash` e `hash = SHA-256(campos canônicos)` encadeado por funcionário
  (transação com `pg_advisory_xact_lock(hashtext(userId))` para evitar corrida). Alterar um registro antigo quebra a
  corrente dos seguintes.
- **Auditoria**: ações administrativas (empresa, locais, equipe, configurações, biometria) vão para `audit_logs` com
  autor, IP e metadados.

### Códigos de erro da API de ponto

| HTTP | `code` | Significado |
| --- | --- | --- |
| 400 | `CHALLENGE_INVALID` / `CHALLENGE_REUSED` | Desafio expirado, adulterado ou já utilizado |
| 422 | `LIVENESS_FAILED` | Piscada não confirmada |
| 422 | `FACE_MISMATCH` | Rosto não reconhecido (inclui `score`) |
| 409 | `FACE_NOT_ENROLLED` | Funcionário ainda não cadastrou o rosto |
| 422 | `INVALID_GEOMETRY` | Mapa de 68 pontos inválido (formato ou valores) |
| 422 | `OUTSIDE_GEOFENCE` | Fora da área com política `bloqueio` |
| 422 | `LOCATION_REQUIRED` | Sem localização confiável com política `bloqueio` |
| 409 | `WORK_SITE_UNAVAILABLE` | Sede vinculada ao funcionário está inativa (ou removida) e a política de cerca está ativa |
| 409 | `DUPLICATE_PUNCH` | Mesmo tipo repetido dentro de 60 s |
| 409 | `DAILY_LIMIT` | Mais de 16 marcações no dia |
| 422 | `INVALID_DESCRIPTOR` | Vetor facial inválido |

## Estrutura do projeto

```
src/
  app/
    (app)/                  # área autenticada (shell com sidebar no desktop e bottom nav no celular)
      ponto/                # registrar ponto (câmera + liveness + GPS)
      historico/            # espelho do funcionário por mês (navegação entre meses, impressão)
      rosto/                # consentimento LGPD + cadastro/recadastro/remoção da biometria
      admin/                # painel de gestão
        page.tsx            # visão geral (equipe agora, 7 dias, métricas, checklist, código)
        funcionarios/       # equipe, papéis, cargos, ativar/desativar, redefinir rosto
        locais/             # locais e cerca virtual
        registros/          # todas as marcações com filtros e exportação CSV
        relatorios/         # resumo do mês + espelho de ponto dia a dia (imprimir/PDF/CSV)
        auditoria/          # trilha de auditoria filtrável
        configuracoes/      # empresa, fuso, cerca, código de convite, LGPD
    api/
      auth/[...all]/        # Better Auth
      empresa/, empresa/entrar/
      rosto/                # POST cadastra, DELETE revoga e apaga
      ponto/desafio/, ponto/
      admin/locais/, admin/locais/[id]/
      admin/funcionarios/[id]/, admin/funcionarios/[id]/rosto/
      admin/config/, admin/config/codigo/
      admin/registros/export/   # CSV (;, BOM UTF-8, proteção contra injeção de fórmulas)
    entrar/, cadastro/, onboarding/, offline/, page.tsx (landing)
    fonts/                # Syne, Space Grotesk e Space Mono (woff2 locais da identidade Urdume)
    globals.css           # tokens da marca Urdume (Tinta, Papel, Sálvia, Terracota, Azul, Âmbar) e utilidades
  components/               # UI (button, input, card, badge, alert), logo (símbolo Urdu ID = U + ponto; assinatura Urdume), shell, punch-panel, face-enroll, admin/*
  db/
    auth-schema.ts          # user, session, account, verification (Better Auth)
    app-schema.ts           # organizations, memberships, work_sites, face_templates, time_records, audit_logs
    index.ts                # cliente Drizzle
  lib/
    face.ts                 # normalização dos 68 pontos, distância geométrica, dupla prova e consistência (servidor)
    face-client.ts          # carregamento dos modelos, alinhamento, piscada, câmera (navegador)
    geo.ts                  # Haversine + política de cerca virtual
    time.ts                 # dia local em UTC, resumo de jornada, formatação
    security.ts             # token HMAC, nonce, hash encadeado, CSV, código de convite
    validation.ts           # schemas Zod
    session.ts / api.ts     # guardas de sessão/papel e respostas JSON
    auth.ts / auth-client.ts
public/
  models/                   # pesos do face-api (gerados por npm run setup)
  icons/, sw.js             # PWA
drizzle/                    # migrações SQL
scripts/                    # cópia dos modelos e geração de ícones
tests/                      # Vitest (geo, face, time, security, validation)
```

### Modelo de dados (resumo)

- `organizations`: nome, `timezone`, `geofence_policy`, `join_code` único.
- `memberships`: vínculo usuário↔empresa (único por usuário), `role`, `active`, `employee_code`, `position`,
  `department`, `work_site_id` (sede fixa do funcionário; nulo = qualquer local ativo; `SET NULL` ao excluir o
  local), campos de consentimento biométrico (data, versão do termo, revogação).
- `work_sites`: locais (sedes) com latitude, longitude, raio e `active`.
- `face_templates`: até 3 modelos por usuário/empresa, cada um com `descriptor` (128 números, JSONB) e `geometry`
  (68 pontos normalizados = 136 números, JSONB; nulo apenas em modelos legados), `model_version`
  (`urdu/mapa-vetorial@2`). **Sem imagens.**
- `time_records`: tipo, `recorded_at` (servidor), `client_reported_at`, `clock_drift_seconds`, GPS + precisão +
  distância + status, `face_score`/`face_threshold`, liveness, `flags`, IP, user agent, `prev_hash`/`hash`.
- `audit_logs`: trilha de ações administrativas.

## Privacidade e LGPD

- **Dado sensível tratado com o mínimo necessário**: apenas mapas vetoriais (68 pontos geométricos normalizados +
  128 números de aparência); a foto/vídeo nunca é enviada, gravada ou exibida de volta. Os vetores não permitem
  reconstruir a imagem do rosto.
- **Consentimento específico e destacado** (art. 11, I) na tela `/rosto`, com data e versão do termo
  (`BIOMETRIC_CONSENT_VERSION = "2026-01"`) gravadas no vínculo. Se o termo mudar, cadastros antigos precisam
  aceitar a nova versão ao recadastrar.
- **Revogação fácil**: o próprio funcionário apaga os dados faciais em `/rosto` (o consentimento é marcado como
  revogado e os modelos são excluídos). O gestor pode redefinir o rosto de alguém em “Funcionários” para forçar novo
  cadastro; a exclusão do usuário remove tudo em cascata.
- **Localização pontual**: pedida só no momento da marcação, sem rastreamento em segundo plano.
- **Auditoria** de quem alterou o quê.

## Testes e verificação

```bash
npm run typecheck   # sem erros
npm test            # 5 arquivos, 88 testes
npm run build       # build de produção OK
```

Os testes cobrem geolocalização (Haversine, políticas, tolerância, precisão, cerca restrita à sede vinculada), comparação facial (distância,
validação de descritor, consistência do cadastro), tempo (fuso, dia local, meses, intervalo em aberto, sequência de
marcações, resumo de jornada, deriva de relógio), segurança (token HMAC, nonce de uso único, hash encadeado, CSV seguro,
código de convite) e validação Zod.

Além disso, o fluxo completo foi exercitado contra o servidor de desenvolvimento: cadastro de dono e funcionário,
criação de empresa, convite por código, locais, configurações, cadastro facial, desafio, marcações dentro/fora da
área com e sem vivacidade, bloqueio de replay, duplicidade, hierarquia de papéis, desativação com derrubada de sessão,
exportação CSV (inclusive filtrada por funcionário) e as páginas de relatórios/espelho, auditoria e histórico mensal.
Também foram verificados o vínculo de funcionário à sede (edição em Funcionários, contagem em Locais, filtro por
sede, rejeição de local de outra empresa, `Sede Matriz` no espelho e o aviso de sede inativa em `/ponto`).

## Limitações conhecidas e próximos passos

- **Estado em memória**: nonces de desafio e rate limits vivem na memória do processo. Funciona em instância única;
  para múltiplas instâncias/serverless use Redis ou uma tabela no Postgres.
- **Vivacidade por piscada** é básica (e pode ser burlada por vídeo muito elaborado). Próximo passo: modelo de
  liveness no servidor ou SDK dedicado.
- **Sem recuperação de senha nem verificação de e-mail** (nenhum provedor de e-mail configurado). O gestor pode
  orientar o funcionário; em produção, configure um provedor gratuito (ex.: Resend) no Better Auth.
- **Uma empresa por usuário** no MVP. Multiempresa por usuário exigiria seletor de empresa e ajuste dos índices.
- **Sem fechamento/ajuste de jornada, banco de horas, feriados ou escala**: o sistema registra e resume; regras
  trabalhistas específicas ficam para a evolução do produto.
- **PWA offline** guarda apenas a página “sem conexão” e os arquivos estáticos/modelos; registrar ponto exige
  internet (a hora é do servidor).
- **Endereço por texto** não é geocodificado (sem chave de mapa): o cadastro de local usa GPS atual ou coordenadas.
- **Sem criptografia em repouso no nível da aplicação** para descritores: use o disco criptografado do provedor de
  banco e backups protegidos.

## Solução de problemas

- **Câmera bloqueada**: o navegador exige HTTPS ou `localhost`. Verifique o cadeado na barra de endereço e as
  permissões de câmera do site; o `Permissions-Policy` do app permite câmera e localização apenas para a própria
  origem.
- **“Localização imprecisa”**: use ao ar livre ou perto de janela; o sistema descarta leituras com precisão pior que
  300 m e aceita tolerância de até 30 m extra além do raio.
- **Modelos não carregam**: rode `npm run setup` e confirme que `public/models` contém os 6 arquivos
  (`tiny_face_detector_model-*`, `face_landmark_68_model-*`, `face_recognition_model-*`).
- **`DATABASE_URL não configurada`**: crie o `.env` a partir de `.env.example` e suba o banco com `docker compose up -d`.
