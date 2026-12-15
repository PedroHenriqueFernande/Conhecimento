---
projeto: "[[GestãoNF]]"
atualizado: 2026-11-11
---

# Decisões técnicas

Resumo das decisões já tomadas. O texto completo fica no repositório: `ArquivosMD/CONTEXTO-MESTRE.md` (seções 205 "Decisões já consideradas fortes" e 204 "Decisões em aberto"), `ArquivosMD/adr-00*.md` e `docs/architecture/adr-*.md`.

## Arquitetura geral

- **Monólito modular** organizado por domínio; nada de microsserviços sem necessidade concreta.
- **Um backend para todos os canais.** Web, WhatsApp e futuro app usam o mesmo serviço (`createSale`, nunca `createSaleFromAI`).
- **PostgreSQL é a fonte de verdade.** Redis serve a filas, locks e controles temporários, não a cache genérico.
- **Outbox transacional** para eventos que não podem se perder (WhatsApp, NFS-e, e-mail). A fila pode entregar o mesmo job mais de uma vez; a unicidade é garantida no banco.
- **Multiempresa desde o início:** `company_id` em praticamente tudo, FKs compostas, `users` N:N `companies`.
- **Idempotência** em todo comando de escrita relevante (chave + hash da requisição) e **concorrência otimista** por versão.
- **Dinheiro** em `NUMERIC`, nunca float.
- **Código pragmático:** sem abstrações sem problema atual, sem Clean Architecture completa, sem repositórios genéricos.

## Stack

Decisões fortes do contexto mestre: TypeScript, Node.js, NestJS + Fastify, PostgreSQL, Drizzle, React + Vite, BullMQ, Cloudflare R2, OpenAI via provider, WhatsApp oficial (Meta). Também listadas, mas ainda não presentes no repositório: Neon, React Native + Expo, Turborepo, OpenTelemetry, Sentry e GitHub Actions.

## Contas e assinatura

- Contratação (`accounts`) separada de empresa; plano e permissão são conceitos distintos.
- Ativação de plano só por um adaptador interno de cobrança (`applySubscription`), sem rota pública.
- Não fixar preço ou funcionalidade pelo nome do plano.

## Fiscal

- Integração **direta** com a SEFIN Nacional, sem provedor intermediário (ADR de 29/10/2026).
- Emissão em worker via outbox; número da DPS reservado só no comando de emissão.
- Timeout = resultado desconhecido; consultar antes de reenviar; sem retry cego de POST.
- XML assinado e oficial persistidos no PostgreSQL antes de concluir; cópia no R2 depois.
- Homologação primeiro; produção exige liberação explícita.
- Certificado A1 por empresa em tabela própria, cifrado, sem download (ADR de 21/10/2026).
- Regras tributárias com revisões imutáveis e vigência; snapshot no item do pedido (ADR de 21/10/2026).
- NFS-e primeiro; NF-e e NFC-e depois (decisão de 06/10/2026).

## CRM (ADR-008, 13/10/2026)

- Contato do CRM separado de Cliente.
- Cada entrada preserva origem e UTMs; não há cadastro separado de campanhas.
- Contato, entrada, card e histórico gravados juntos; reenvios não duplicam.
- Duplicatas são sugeridas, nunca mescladas automaticamente.
- Coluna e status independentes.
- Conversão de proposta cria pedido rascunho; automação de ganho configurável.

## WhatsApp e Nero

- Número oficial único da plataforma (ADR-007): vínculo por remetente + empresa confirmada por QR; várias empresas por número.
- A IA não acessa o banco; usa ferramentas sobre os serviços de domínio.
- Toda escrita com resumo determinístico e confirmação explícita; lote atômico.
- Memória de conversa no banco, expiração de 60 min.
- Transcrição pela API paga da OpenAI, sem conversão local.
- O WhatsApp é canal operacional do dono e dos funcionários, não atendimento ao cliente final.
- Ordem de construção: o secretário seria uma das últimas funcionalidades (decisão de 06/10/2026), o que se confirmou.

## Processo de desenvolvimento

- Agentes não fazem commit; as alterações ficam no working tree para Pedro revisar.
- Testes novos são temporários: criados, executados, conferidos e apagados com os resultados.
- Planos e especificações em `docs/superpowers/` (fluxo superpowers: spec → plano → execução por subagentes → revisão).
- Português do Brasil em textos, comentários e mensagens.
- Desenvolvimento local com Docker antes de qualquer produção.
