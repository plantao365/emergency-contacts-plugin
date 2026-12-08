# Contatos de emergência: plugin do Plantão365

[![ci](https://github.com/plantao365/plugin-emergency-contacts/actions/workflows/ci.yml/badge.svg)](https://github.com/plantao365/plugin-emergency-contacts/actions/workflows/ci.yml)

Quem acionar em incidente, por equipe. É também o **plugin de referência** do kernel do [Plantão365](https://github.com/plantao365/app): use como ponto de partida para o seu.

## O que ele faz

- Tela **Contatos** no menu, com listagem e formulário; o que cada papel faz depende das [permissões](#permissões) que receber.
- Seção "Contatos de emergência" no Perfil (slot `profile.sections`).
- E-mail com os contatos para quem entra na equipe (evento `team.member_added`).
- Marca para revisão os contatos sem edição no prazo configurado: na ativação do plugin e, depois, a cada 6 horas.
- Ajustes em **Configuração › Plugins** (gestor): prazo de revisão em dias e envio do e-mail.

## Requisitos

- Plantão365 com o kernel de plugins (contrato `^2.0.0`, o das permissões por papel).
- Node 22 ou mais novo.

> O kernel de plugins ainda está em desenvolvimento na branch `feat/microkernel-plugins` do Plantão365 e sai na versão 2.0.0.

## Permissões

O plugin declara cinco permissões no manifesto; o kernel as publica com o prefixo `emergency-contacts.` no cadastro de papéis. **Declarar não concede acesso**: só o Admin as recebe sozinho, então depois de instalar atribua-as aos papéis que devem usar o plugin, em **Configuração › Papéis** (veja [Papéis e permissões](https://github.com/plantao365/app/wiki/Papeis-e-Permissoes)).

| Permissão                             | Libera                                                                        |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `emergency-contacts.contact:view`     | Menu e lista de contatos, e a seção no Perfil (convidado também, se o papel tiver) |
| `emergency-contacts.contact:view-notes` | Campo de observações na lista                                               |
| `emergency-contacts.contact:create`   | Botão "Novo contato" e a tela de cadastro                                     |
| `emergency-contacts.contact:edit`     | Tela de edição e salvar alterações                                            |
| `emergency-contacts.contact:delete`   | Botão Excluir no formulário de edição                                         |

Para reproduzir o comportamento da versão anterior: Gestor com as cinco; Membro e Convidado com `contact:view`.

- As permissões valem na **equipe ativa** do usuário.
- O convidado só lê (`guestReadPaths`: `/contacts`) e ainda precisa de `contact:view` no papel dele.
- Atualizar o plugin remove dos papéis as permissões que a versão nova deixou de declarar.
- Vindo da 1.x (papéis fixos Gestor/Membro)? Veja a [migração do SDK](https://github.com/plantao365/app/wiki/Plugins-Migracao-do-SDK).

## Instalar na sua instância

Cada instância só aceita pacotes assinados por uma chave que ela confia. Antes de instalar, cadastre a chave pública do publicador em **Configuração › Plugins › Chaves** (ou em `PLUGIN_PUBLIC_KEYS`).

Baixe o `.p365` e o `.p365.sig` do [último release](https://github.com/plantao365/plugin-emergency-contacts/releases/latest) e envie os dois em **Configuração › Plugins › Instalados › Instalar de arquivo**; o aviso de risco pede confirmação e **Habilitar após instalar** já ativa o plugin. Qualquer gestor da instância pode instalar. Troque `<versão>` abaixo pela versão do arquivo.

Os mesmos arquivos também estão no [GitHub Packages](https://github.com/plantao365/plugin-emergency-contacts/pkgs/npm/plugin-emergency-contacts). O registro exige um token com `read:packages` no `~/.npmrc` (`//npm.pkg.github.com/:_authToken=SEU_TOKEN`):

```sh
npm pack @plantao365/plugin-emergency-contacts --@plantao365:registry=https://npm.pkg.github.com
tar -xzf plantao365-plugin-emergency-contacts-<versão>.tgz --strip-components=1 package/emergency-contacts-<versão>.p365 package/emergency-contacts-<versão>.p365.sig
```

Pela linha de comando, com o `.sig` ao lado do pacote e `PLUGIN_INSTALL_TOKEN` definido na API:

```sh
npm ci
npx plantao-plugin install emergency-contacts-<versão>.p365 --url https://plantao.exemplo --token "$PLANTAO365_PLUGIN_TOKEN"
```

Compilando por conta própria (`npm run build`), assine com a sua chave: `keygen --out ~/.plantao365` (uma vez; imprime a chave pública a cadastrar) e `sign <arquivo>.p365 --key ~/.plantao365/plugin-signing.pem`.

Sem marcar **Habilitar após instalar**, um gestor habilita o plugin em **Configuração › Plugins**. Menu e telas atualizam na aba que fez a ação; outras abas e usuários precisam recarregar a página. Atualizar é instalar o pacote da versão nova: com o plugin habilitado, ela entra na hora, sem reiniciar a API.

## Comportamento no kernel

- **Eventos**: o e-mail de boas-vindas (`team.member_added`) só é entregue se o plugin estiver ativo quando o evento é processado; evento processado com o plugin desabilitado não é reenviado depois. Falha tem até 5 tentativas.
- **Migrações**: rodam uma vez entre réplicas (advisory lock), no schema `plugin_emergency_contacts`.
- **Remover**: mantém os dados; remover com `purge` apaga o schema, sem volta.
- **Auditoria**: ações do plugin entram no `audit_log` com o prefixo `emergency-contacts.`.
- **Loja**: desligada até a v3; a instalação é só manual.

Operação completa: [Plugins: operação](https://github.com/plantao365/app/wiki/Plugins-Operacao).

## Estrutura

| Caminho                  | Papel                                                         |
| ------------------------ | ------------------------------------------------------------- |
| `plantao365.plugin.json` | Manifesto: id, versão, contrato do kernel e `settingsSchema`  |
| `server/index.ts`        | Rotas em `/api/extensions/emergency-contacts`, evento e job   |
| `server/contacts.ts`     | Regras e SQL, no schema `plugin_emergency_contacts`           |
| `web/index.tsx`          | Rotas em `/ext/emergency-contacts`, menu e slot               |
| `web/vite.config.ts`     | Remote Module Federation; mantenha o `root` **absoluto**      |
| `migrations/`            | Pares `NNNN_nome.up.sql` / `.down.sql`, idempotentes (`if not exists` / `if exists`) |
| `vendor/`                | SDKs empacotados até a publicação deles                       |

## SDKs

O `plugin-sdk` (contrato, lint de estilo e CLI `plantao-plugin`) e o `web-sdk` (componentes e tokens) estão em `vendor/` como `.tgz`. Os `.tgz` atuais foram gerados da branch `feat/plugin-permissions` do Plantão365 (contrato 2.0.0, ainda sem release) e devem ser refeitos a partir da versão publicada. Quando o Plantão365 publicar os dois no GitHub Packages, troque as dependências `file:vendor/...` pela versão publicada.

Guia completo do autor: [Plugins: guia do autor](https://github.com/plantao365/app/wiki/Plugins-Guia-do-Autor); contrato do kernel: [Plugins: contrato](https://github.com/plantao365/app/wiki/Plugins-Contrato).

## Desenvolvimento

```sh
npm run typecheck
npm test
npm run build
```

Fluxo, convenção de commits e release automático: [CONTRIBUTING](CONTRIBUTING.md). Versões publicadas: [releases](https://github.com/plantao365/plugin-emergency-contacts/releases).

## Licença

[GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`).
