---
projeto: "[[GestãoNF]]"
atualizado: 2026-11-11
---

# Emissão fiscal (NFS-e)

Integração **direta** com a SEFIN Nacional (Emissor Nacional da NFS-e), sem provedor intermediário. Recorte: prestador estabelecido no Brasil, MEI/SIMEI ou ME/EPP do Simples Nacional, emissão regular a partir de pedido confirmado.

**Situação em 11/11/2026: implementado para homologação (produção restrita). A emissão em produção está bloqueada no código.**

Fontes: `docs/architecture/adr-nfse-national-emission.md`, `nfse-national-homologation.md`, `nfse-pre-cadastros.md`, `nfse-series-tax-control.md`, `adr-company-fiscal-certificate.md`, `adr-fiscal-sale-configuration.md`, `ArquivosMD/nfse-nacional-novembro-2026.md` e a spec de 06/11/2026 (correção, cancelamento e substituição).

## Contexto regulatório (registrado nas pesquisas do projeto)

- ME/EPP do Simples que emitem NFS-e usam o Emissor Nacional para competências a partir de **01/11/2026**, independentemente do emissor municipal. MEI já tinha a obrigação antes.
- A competência é definida pela **data da prestação**, não pelo clique.
- Outros regimes podem continuar em emissores municipais: não estão cobertos.
- IBS/CBS para o Simples a partir de 2027 é um tema separado, ainda não tratado.
- NF-e e NFC-e: decisão de Pedro em 06/10/2026 é lançar NFS-e primeiro; os outros documentos ficam para depois.

## Pré-cadastros

- **Empresa:** CPF/CNPJ, PF/PJ, endereço com IBGE, inscrição municipal, CNAE, opção do Simples, regime de apuração, regime IBS/CBS do Simples, CAEPF, regime especial.
- **Serviço:** código de tributação nacional, NBS, atividade do Simples, códigos municipais por IBGE.
- **Cliente (tomador):** CPF/CNPJ, endereço, inscrição municipal, dados de estrangeiro.
- Dados fiscais são opcionais ao salvar; a completude só é exigida na emissão.

## Configuração fiscal (`/fiscal/series` e `/fiscal/tributacao`, OWNER/ADMIN)

- **Séries:** por empresa, ambiente (`HOMOLOGATION`/`PRODUCTION`), município, CNPJ e número da série; contador próximo número; avanço manual só para frente, com motivo e registro.
- **Regras tributárias:** perfis por empresa, por serviço ou por serviço + município, com revisões imutáveis e data de vigência (alíquotas ISS até 5%, PIS, COFINS, CSLL, IR, INSS e sugestão de retenção de ISS).
- No pedido, o usuário escolhe opcionalmente uma regra para todos os itens; o item guarda uma cópia da revisão. A série é associada automaticamente (a padrão compatível). Nenhum número de DPS é reservado ao salvar ou confirmar o pedido.

## Certificado digital

- A1 (PFX) da própria empresa, enviado em `/empresa` por OWNER ou ADMIN. Um certificado ativo por empresa; o CPF/CNPJ do certificado precisa bater com o cadastro (o ADR prevê e-CNPJ da prestadora no primeiro caminho).
- PFX e senha cifrados no PostgreSQL (`FISCAL_CERTIFICATE_ENCRYPTION_KEY`, com rotação por ID). Nenhuma rota de download.
- Validação local e da cadeia ICP-Brasil a partir de `config/fiscal/icp-brasil-ca.pem`.
- Para mudar CPF/CNPJ, tipo ou país da empresa, é preciso desativar o certificado antes.
- A3, procuração e certificado de terceiros: não suportados.

## Ciclo de emissão

1. **Prontidão** (`GET /fiscal/nfse/readiness`) e teste de conexão.
2. **Prévia** (`POST /sales/:id/nfse/preview`): monta o snapshot, valida contra o XSD, aponta pendências e mostra a divisão em grupos. Não assina, não transmite e não reserva número. Há PDF da prévia (`DanfsePreview` no frontend).
3. **Emissão** (`POST /sales/:id/nfse/emissions`, OWNER/ADMIN): na mesma transação reserva os números das DPS, grava solicitação, DPS e evento na outbox (`nfse.process`).
4. **Worker:** assina o XML (XMLDSIG), transmite com mTLS, registra cada tentativa e grava XML assinado e XML oficial no banco antes de concluir. Depois arquiva o XML no R2 (`nfse.archive`).
5. Timeout ou erro de rede → `UNKNOWN`; consulta a DPS (`LOOKUP_DPS`) antes de qualquer reenvio. Reconciliação manual em `/fiscal/nfse/dps/:id/reconcile`.
6. Download do XML oficial em `/fiscal/nfse/documents/:id/xml`.

Um pedido pode gerar mais de uma DPS quando os serviços têm classificações fiscais diferentes. Rejeição de um grupo não desfaz outro autorizado.

**Estados**
- DPS: `RESERVED`, `READY`, `SENDING`, `UNKNOWN`, `REJECTED`, `AUTHORIZED`.
- NFS-e: `AUTHORIZED`, `CANCELLED`, `SUBSTITUTED`.
- Evento de documento: `PENDING`, `READY`, `SENDING`, `UNKNOWN`, `REGISTERED`, `REJECTED`.

## Correção, cancelamento e substituição (homologação)

Implementados em 06/11/2026 (`nfse-document-actions.service.ts`):
- **Correção de rejeição:** nova solicitação de emissão para os itens ainda não cobertos.
- **Cancelamento:** evento `e101101` com motivo (códigos 1, 2 ou 9 e texto de 15 a 255 caracteres), processado pelo worker (`nfse.event`).
- **Substituição:** abre a substituição, o pedido pode ser corrigido e a nova DPS sai com `<subst>`; ao autorizar, a original vira `SUBSTITUTED` na mesma transação.

Em produção, cancelamento e substituição devolvem "ainda não está disponível".

## Trava fiscal do pedido

`sale-fiscal-state.ts` é a fonte única do que o histórico fiscal permite:
- DPS ou evento em processamento → pedido não pode ser editado nem cancelado.
- NFS-e autorizada → não pode editar nem cancelar, exceto edição durante uma substituição aberta.
- Serviços já cobertos por nota autorizada não podem ser emitidos de novo.

## Flags que liberam o envio

`NFSE_HOMOLOGATION_ENABLED=true`, `NFSE_CONTRACT_CONFIRMED=true` (contrato conferido no Swagger oficial), `NFSE_SEFIN_HOMOLOGATION_URL`, `NFSE_SIGNATURE_PROFILE` (`RSA_SHA1` ou `RSA_SHA256`) e o pacote ICP-Brasil. Contratos XSD fixados em `backend/src/fiscal/contracts/homologation-20261020/`.

## Pendências para produção

- Habilitar produção: pacote de leiaute de produção, validações próprias e liberação explícita.
- Gestão de chaves (KMS), backup recuperável e trilha de auditoria antes de aceitar certificados reais de clientes.
- Revogação de certificado e autorização remota não demonstradas em ensaio.
- DANFSe oficial: não verificado (existe PDF de prévia).
- Envio da nota ao cliente por e-mail ou WhatsApp: não implementado (fase 5/6 do Nero).
- Retenções, benefícios, construção civil, exportação, MEI vs. ME/EPP: cada caso precisa de cenário de aceite próprio.
- Nenhuma nota autorizada no ambiente oficial estava registrada na documentação de 30/10/2026; se isso mudou depois, não está documentado (ver [[GestãoNF - Estado da Implementação]]).
