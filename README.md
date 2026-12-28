<p align="center"><img src="docs/emergency-contacts-icon.png" width="96" alt="Plantão365 + Contatos de emergência" /></p>

# Contatos de emergência: plugin do Plantão365

[![ci](https://github.com/plantao365/emergency-contacts-plugin/actions/workflows/ci.yml/badge.svg)](https://github.com/plantao365/emergency-contacts-plugin/actions/workflows/ci.yml)

Quem acionar em incidente, por equipe. É também o **plugin de referência** do kernel do [Plantão365](https://github.com/plantao365/app): use como ponto de partida para o seu.

## O que ele faz

- Tela **Contatos** no menu (grupo Escala), da **equipe ativa**: listagem em ordem alfabética com busca (nome, função e telefone, sem acento e sem diferenciar maiúsculas), filtro **Só a revisar**, paginação e telefone clicável (`tel:`). Cadastro e edição em rota própria (`/ext/emergency-contacts/new` e `/ext/emergency-contacts/:id`). O que cada pessoa faz depende das [permissões](#permissões) do papel dela.
- Contato: nome (obrigatório, até 100 caracteres), telefone (obrigatório, de 8 a 20 dígitos), função (até 60) e observações (até 500). A API e o formulário aplicam as mesmas regras.
- Seção "Contatos de emergência" no Perfil (slot `profile.sections`), somente leitura, para quem tem `contact:view`.
- E-mail com nome, função e telefone dos contatos (sem observações) para quem entra na equipe (evento `team.member_added`); equipe sem contatos não envia.
- Marca **Revisar** nos contatos sem edição no prazo configurado: na ativação do plugin e, depois, a cada 6 horas. Salvar o contato conta como revisão.
- Criar, editar e excluir entram na auditoria do Plantão365.
- Ajustes em **Configuração › Plugins** (quem tem `plugin:edit`): prazo de revisão em dias (30 a 730, padrão 180) e envio do e-mail (ligado por padrão).

## Requisitos

- Plantão365 2.8.0 ou mais novo, com o kernel de plugins na versão 2.9.0 (`kernelApi` `^2.9.0`). Em kernel anterior esta versão do plugin não instala.
- Node 22 ou mais novo.
- Três acessos ao core, declarados em `requires` e autorizados pelo administrador na instalação: `members:read` (achar quem entrou na equipe), `members:email` (destinatário do aviso) e `teams:read` (nome da equipe no e-mail). O plugin lê esses dados pelo `ctx.core`, não direto das tabelas.

## Permissões

O plugin declara cinco permissões no manifesto; o kernel as publica com o prefixo `emergency-contacts.` no cadastro de papéis. **Declarar não concede acesso**: só o Admin as recebe sozinho, então depois de instalar atribua-as aos papéis que devem usar o plugin, em **Configuração › Papéis** (veja [Papéis e permissões](https://github.com/plantao365/app/wiki/Papeis-e-Permissoes)).

| Permissão                             | Libera                                                                        |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `emergency-contacts.contact:view`       | Menu e lista de contatos, e a seção no Perfil (convidado também, se o papel tiver) |
| `emergency-contacts.contact:view-notes` | Campo `notes` na resposta da lista (`GET /contacts`); sem ela a API o omite |
| `emergency-contacts.contact:create`     | Botão "Novo contato" e a tela de cadastro                                   |
| `emergency-contacts.contact:edit`       | Botão Editar, tela de edição (que mostra as observações) e salvar alterações |
| `emergency-contacts.contact:delete`     | Botão Excluir no formulário de edição, com confirmação                      |

A listagem e o Perfil não exibem observações: elas só aparecem no formulário de edição, que exige `contact:edit` e recebe o contato completo da API. Por isso `contact:view-notes` vale para quem consome a API da lista.

Para reproduzir o comportamento da versão anterior: Gestor com as cinco; Membro e Convidado só com `contact:view`.

- As permissões valem na **equipe ativa** do usuário.
- O convidado só lê (`guestReadPaths`: `/contacts`) e ainda precisa de `contact:view` no papel dele.
- Atualizar o plugin remove dos papéis as permissões que a versão nova deixou de declarar.
- Vindo da 1.x (papéis fixos Gestor/Membro)? Veja a [migração do SDK](https://github.com/plantao365/app/wiki/Plugins-Migracao-do-SDK).

## Instalar na sua instância

O Plantão365 2.0 não verifica assinatura de pacote: a barreira é o aceite do risco (o plugin executa código no servidor). O release ainda publica o `.p365.sig` para quando a verificação voltar (milestone "Marketplace de plugins"); hoje ele pode ser ignorado.

Baixe o `.p365` do [último release](https://github.com/plantao365/emergency-contacts-plugin/releases/latest) e envie em **Configuração › Plugins › Instalados › Instalar de arquivo**; a revisão mostra a compatibilidade e os acessos ao core que o plugin pede, o aviso de risco pede confirmação e **Habilitar após instalar** já ativa o plugin. Quem tem `plugin:install` (por padrão, o Gestor) pode instalar. Troque `<versão>` abaixo pela versão do arquivo.

Os mesmos arquivos também estão no [GitHub Packages](https://github.com/plantao365/emergency-contacts-plugin/pkgs/npm/plugin-emergency-contacts). O registro exige um token com `read:packages` no `~/.npmrc` (`//npm.pkg.github.com/:_authToken=SEU_TOKEN`):

```sh
npm pack @plantao365/plugin-emergency-contacts --@plantao365:registry=https://npm.pkg.github.com
tar -xzf plantao365-plugin-emergency-contacts-<versão>.tgz --strip-components=1 package/emergency-contacts-<versão>.p365
```

Pela linha de comando, com `PLUGIN_INSTALL_TOKEN` definido na API (`--accept-risk` confirma o aceite do risco; `--grant-all` autoriza os três acessos ao core):

```sh
npm ci
npx plantao-plugin install emergency-contacts-<versão>.p365 --url https://plantao.exemplo --token "$PLANTAO365_PLUGIN_TOKEN" --accept-risk --grant-all
```

Compilando por conta própria: `npm run build` gera o `.p365` na raiz.

Sem marcar **Habilitar após instalar**, quem tem `plugin:enable` habilita o plugin em **Configuração › Plugins**. Menu e telas atualizam na aba que fez a ação; outras abas e usuários precisam recarregar a página. Atualizar é instalar o pacote da versão nova: com o plugin habilitado, ela entra na hora, sem reiniciar a API.

## Comportamento no kernel

- **Eventos**: o e-mail de boas-vindas (`team.member_added`) só é entregue se o plugin estiver ativo quando o evento é processado; evento processado com o plugin desabilitado não é reenviado depois. Falha tem até 5 tentativas.
- **Migrações**: rodam uma vez entre réplicas (advisory lock), no schema `plugin_emergency_contacts`.
- **Desabilitar** tira o plugin do ar e mantém os dados. **Remover** também os mantém; remover com `purge` apaga o schema, sem volta.
- **Auditoria**: ações do plugin entram no `audit_log` com o prefixo `emergency-contacts.`.
- **Loja**: desligada até a v3; a instalação é só manual.

Operação completa: [Plugins: operação](https://github.com/plantao365/app/wiki/Plugins-Operacao).

## Estrutura

| Caminho                  | Papel                                                         |
| ------------------------ | ------------------------------------------------------------- |
| `plantao365.plugin.json` | Manifesto: id, versão, contrato do kernel e `settingsSchema`  |
| `server/index.ts`        | Rotas em `/api/extensions/emergency-contacts`, evento e job   |
| `server/contacts.ts`     | Validação e SQL, no schema `plugin_emergency_contacts`        |
| `web/index.tsx`          | Rotas em `/ext/emergency-contacts`, menu e slot               |
| `web/ContactsList.tsx`, `ContactForm.tsx`, `ProfileContacts.tsx` | Listagem, formulário e seção do Perfil |
| `docs/`                  | Ícone do plugin                                               |
| `web/vite.config.ts`     | Remote Module Federation; mantenha o `root` **absoluto**      |
| `migrations/`            | Pares `NNNN_nome.up.sql` / `.down.sql`, idempotentes (`if not exists` / `if exists`) |
| `vendor/`                | SDKs empacotados até a publicação deles                       |

## SDKs

O `plugin-sdk` (contrato, lint de estilo e CLI `plantao-plugin`) e o `web-sdk` (componentes e tokens) estão em `vendor/` como `.tgz`. Os `.tgz` atuais (2.8.0) foram gerados a partir do core do Plantão365; refaça-os quando o contrato mudar. O Plantão365 já publica os dois no GitHub Packages (a partir da 2.0.0); este plugin segue com os `.tgz` até trocar as dependências `file:vendor/...` pela versão publicada.

Guia completo do autor: [Plugins: guia do autor](https://github.com/plantao365/app/wiki/Plugins-Guia-do-Autor); contrato do kernel: [Plugins: contrato](https://github.com/plantao365/app/wiki/Plugins-Contrato).

## Assistentes de IA (MCP)

Consultas e alterações para ChatGPT, Claude Code e outros assistentes, pelo servidor MCP do Plantão365 com `MCP_ENABLED=true`. Consultas a partir da versão 2.19.0; alterações a partir da 2.23.0, com `MCP_WRITE_ENABLED=true`. Versões anteriores do app ignoram os campos.

| Ferramenta | O que consulta | Permissão |
| --- | --- | --- |
| `emergency-contacts_list_contacts` | Contatos de emergência da equipe: quem acionar em um incidente, com telefone. | Ver contatos |
| `emergency-contacts_get_contact` | Um contato com todos os campos, inclusive observações. | Editar contato |

| Ferramenta de alteração | O que faz | Permissão |
| --- | --- | --- |
| `emergency-contacts_create_contact` | Cadastra um contato. | Criar contato |
| `emergency-contacts_update_contact` | Altera um contato, substituindo todos os campos. | Editar contato |
| `emergency-contacts_delete_contact` | Exclui um contato. | Excluir contato |

As de alteração nascem desligadas, e o assistente é orientado a pedir confirmação à pessoa antes de cada uma.

O administrador escolhe o que publicar na revisão do plugin ou em **Plugins → Editar**. As consultas incluem o telefone, que vai para o provedor do assistente. Como instalar e usar: [wiki do MCP](https://github.com/plantao365/app/wiki/MCP-Guia-de-Uso).

## Desenvolvimento

```sh
npm ci
npm run typecheck
npm test            # vitest: server (contatos, índice, migração) e web (telas)
npm run build       # compila server e web, roda o lint de estilo e gera o .p365
```

Fluxo, convenção de commits e release automático: [CONTRIBUTING](CONTRIBUTING.md). Versões publicadas: [releases](https://github.com/plantao365/emergency-contacts-plugin/releases).

## Licença

[GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`).
