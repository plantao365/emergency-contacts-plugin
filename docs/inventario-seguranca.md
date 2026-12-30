# Inventário de segurança — plugin emergency-contacts

Repositório: `emergency-contacts-plugin` v2.3.0 (plugin de **referência** do Plantão365 — contatos de emergência por equipe, PII).
Data: 2026-12-30 · Escopo: inventário + plano. **Nada implementado, sem PR, sem issues.**

Por ser o exemplo que outros autores copiam, cada achado marca se é um **padrão replicável** (⚠︎ propaga) — o risco não é só este repo, é toda a safra de plugins que nasce daqui.

## Status de implementação (2026-12-30)

Correções aplicadas na branch `feature/security-inventory-147859` (49/49 testes verdes, typecheck limpo) — **ainda não commitadas**:

- **M1 — corrigido (Opção B, gatear em todos os endpoints).** `GET /contacts/:id` e MCP `get_contact` removem `notes` sem `contact:view-notes`; `PUT /contacts/:id` preserva as observações atuais quando o usuário não tem `view-notes` (não sobrescreve com vazio); front esconde o campo sem a permissão; descrição da permissão no manifesto atualizada. Testes novos em `server/index.test.ts`.
- **B1 — corrigido.** `notes` sai do payload de audit em create/update (nome/função/telefone ficam). Teste novo cobrindo.
- **B2, B3, B4 — não implementados** (não são código deste repo: B2 = verificar auth do core; B3 = decisão de config/papéis; B4 = gate de CI + `overrides`).

Advisories GHSA correspondentes seguem **draft** — publicar só quando sair release com a correção.

## Veredito

**Postura boa.** 0 crítica, 0 alta no runtime. O artefato publicado (`.p365`) não tem CVE conhecido. Os pontos reais são de **privacidade de PII** (observações e telefones) e de **suposições sobre o core** (CSRF), não de falhas clássicas (sem SQLi, sem IDOR cross-team, sem XSS, sem escopo excessivo, sem segredo hardcoded).

### Contagem por severidade

| Severidade | Qtd |
|---|---|
| Crítica | 0 |
| Alta | 0 |
| Média | 1 |
| Baixa | 4 |
| Informativo | 2 |

## Tabela de achados

| # | Sev | Local | Impacto |
|---|-----|-------|---------|
| **M1** | Média ⚠︎ | `server/index.ts:73-86` + `plantao365.plugin.json` (`get_contact`) | `GET /contacts/:id` e a MCP tool `get_contact` devolvem `notes` (observações — PII sensível) exigindo só `contact:edit`, **sem checar `contact:view-notes`**. A listagem oculta `notes` para quem não tem `view-notes`; o detalhe por id não. Papel com `edit` e `view-notes` negado ainda lê as observações — e um assistente de IA com `edit` também, via MCP. Gate de campo aplicado em um endpoint e esquecido no outro. |
| **B1** | Baixa ⚠︎ | `server/index.ts:100-107`, `129-141` | `ctx.audit(... after: value)` grava `notes` e `phone` em claro no audit do core em todo create/update, independentemente de `view-notes`. Quem tem acesso ao audit lê as observações; o plugin não controla retenção/TTL desse dado sensível. |
| **B2** | Baixa ⚠︎ | `server/index.ts` (rotas POST/PUT/DELETE) | Proteção CSRF das rotas de escrita é **delegada ao core** (só `auth.requirePermission`, sem token anti-CSRF próprio). Seguro **se** o app autentica por header `Authorization` (não por cookie ambiente). Suposição não verificável aqui — precisa ser confirmada no contrato do core. |
| **B3** | Baixa ⚠︎ | `plantao365.plugin.json:21` (`guestReadPaths: ["/contacts"]`) | Expõe nomes + telefones (PII) a tokens de **convidado**, desde que o papel do convidado tenha `contact:view`. O `requirePermission` ainda vale, mas o default de papéis de convidado precisa garantir que `contact:view` não é concedido sem querer. |
| **B4** | Baixa | `package-lock.json` / `devDependencies` | `npm audit` do runtime (`--omit=dev`) = **0 vulns**. O audit completo acusa 32 avisos (1 crítica `cross-spawn`, 7 alta — `node-tar`, `ws`, `promzard`, `npm`) **só na cadeia de build/release** (`npm`, `semantic-release`, `@module-federation/vite`). Não entram no `.p365`, mas rodam no pipeline de CI/release → risco de supply-chain no build, não no plugin servido. |
| **I1** | Info | `server/contacts.ts:55-72` vs manifesto `update_contact` | `parseContact` trata `role`/`notes` como opcionais (default `''`), mas o manifesto marca os dois `required: true` no `update_contact`. Divergência de contrato (comportamento), não de segurança. |
| **I2** | Info | `web/types.ts:43-44` e `server/contacts.ts:51-52` | A regex de telefone é duplicada no front e no server. O server é a autoridade (validação de verdade); o risco é só manutenção — manter as duas em sincronia. Sem ReDoS (ambas lineares, primeira regex limita a 40 chars). |

## O que está bem feito (e deve continuar sendo copiado)

- **SQL 100% parametrizado** — `postgres.js` com tagged templates em todas as queries (`server/contacts.ts`); o único identificador interpolado (`${schema}.contacts` no handler de e-mail, `server/index.ts:184`) usa o helper `tx(ctx.schema)` com `ctx.schema` constante do kernel, não entrada do usuário. Sem SQLi.
- **Isolamento por equipe (sem IDOR)** — toda query filtra `team_id = ${teamId}`, com `teamId` vindo de `c.get("teamId")` (header de confiança do kernel), e `getContact`/`update`/`delete` exigem `id` **e** `teamId`. Não dá para ler/editar contato de outra equipe trocando o id.
- **Validação no limite de confiança** — `parseContact` valida tipo, obrigatoriedade, tamanho e formato antes do banco; `isId` valida UUID antes de qualquer query por id.
- **Sem XSS** — todo render é interpolação de texto JSX (React escapa). Nenhum `dangerouslySetInnerHTML`/`innerHTML`. O `href="tel:"` sanitiza o telefone para `[^+0-9]` (`web/ContactsList.tsx:127`), sem brecha para `javascript:`.
- **`requires` mínimo e todo usado** — `members:read`, `members:email`, `teams:read`; os três são consumidos no handler `team.member_added` (`members.list`, `person.email`, `teams.get`). Sem escopo além do necessário.
- **Sem acesso a tabela do core** — dados do core só pelo contrato público `ctx.core` (`members`, `teams`); o plugin só toca o próprio schema `plugin_emergency_contacts`.
- **Log sem PII** — `ctx.logger.info({ marked }, ...)` registra só a contagem, nunca os contatos.
- **Field-level permission existe** — `contact:view-notes` separa observações do resto na listagem (o campo nem sai da API). A ideia é certa; falta só aplicá-la no endpoint de detalhe (ver M1).

## Plano de ajustes priorizado

| Prio | Item | Correção proposta | Esforço |
|------|------|-------------------|---------|
| 1 | **M1** | No `GET /contacts/:id` (e refletir na MCP `get_contact`): se o usuário não tem `contact:view-notes`, remover `notes` da resposta — mesmo padrão já usado em `GET /contacts`. Alternativa de produto: se o acesso por `edit` é intencional, deixar explícito no manifesto/docs que `view-notes` só governa a listagem. Como é o plugin de referência, documentar a regra "gate de campo vale em TODOS os endpoints que retornam o campo". | Baixo (~0,5 dia) |
| 2 | **B1** | Não gravar `notes` no `after`/`before` do audit (ou mascarar), já que é o campo sensível que `view-notes` protege; manter nome/telefone/role é suficiente para rastreabilidade. Reforça o padrão de "não logar o campo protegido". | Baixo (~0,5 dia) |
| 3 | **B2** | Confirmar no `plantao365/app` (`docs/plugins.md`) se as rotas de plugin são autenticadas por header (imune a CSRF) ou por cookie (exige anti-CSRF). Se for cookie, o core precisa de token anti-CSRF; o plugin herda. Registrar a conclusão num comentário/doc do repo de referência. | Baixo (~0,5 dia, maior parte leitura do core) |
| 4 | **B3** | Revisar se algum papel de convidado recebe `contact:view` por padrão; se contatos não devem ser visíveis a convidados, remover `/contacts` de `guestReadPaths` ou documentar a decisão. | Baixo (~0,5 dia) |
| 5 | **B4** | Rodar o pipeline de release com `npm audit --omit=dev` no CI (gate no runtime) e tratar o toolchain à parte: atualizar `semantic-release`/`@module-federation/vite` quando houver release sem o `cross-spawn`/`node-tar`/`ws` vulneráveis, ou fixar via `overrides`. Prioridade de pipeline, não de runtime. | Médio (~1 dia, depende de upstream) |
| 6 | **I1/I2** | Alinhar `parseContact` ao manifesto (`role`/`notes` opcionais vs required) e extrair a regex de telefone para um único módulo compartilhado front/server. Qualidade/manutenção. | Baixo (~0,5 dia) |

## Checklist replicável para auditar os outros plugins

Vindo deste exemplo de referência, vale checar em cada plugin da org:

1. **Gate de campo em todos os endpoints** — se uma permissão esconde um campo (ex.: `view-notes`), confirmar que ela vale na listagem **e** no detalhe **e** nas MCP tools.
2. **PII no audit/log** — o campo protegido não deve cair no audit em claro nem no log.
3. **CSRF** — toda rota de escrita depende da proteção do core; confirmar que o core de fato protege.
4. **`guestReadPaths`** — qualquer path liberado a convidado expõe PII se o papel tiver a permissão; revisar os defaults.
5. **Audit de dependência** — `npm audit --omit=dev` separa runtime (o que importa) do toolchain de build (ruído, mas gate de pipeline).
6. **Tenant** — `team_id` sempre do kernel, nunca do corpo/query; toda query por id filtra também por `teamId`.
