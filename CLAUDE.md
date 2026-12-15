# CLAUDE.md

Plugin de referência do Plantão365 (contatos de emergência). Visão geral no [README](README.md); contribuição no [CONTRIBUTING](CONTRIBUTING.md).

## Idioma

- Código, rotas, chaves JSON e códigos de erro em inglês; texto para o usuário, comentários, testes e commits em pt-BR.

## Regras do core: fonte única no `app`

Não copie regra do core para cá: a cópia envelhece quando o core muda. Antes de mexer em contrato (`ctx`, eventos, `kernelApi`), permissões, telas ou migrações, leia a versão atual no [`plantao365/app`](https://github.com/plantao365/app):

- [`docs/plugins.md`](https://github.com/plantao365/app/blob/main/docs/plugins.md) (contrato, eventos, versionamento do `KERNEL_API_VERSION`) e o [`CLAUDE.md`](https://github.com/plantao365/app/blob/main/CLAUDE.md) do app (padrão de telas). Via CLI: `gh api repos/plantao365/app/contents/docs/plugins.md --jq .content | base64 -d`.
- Quebras de compatibilidade e datas previstas: Discussions › Announcements do `app` (vale dar Watch › Custom › Discussions).
- O workflow `compat` roda toda semana e abre issue se o plugin deixar de servir ao app mais recente.
