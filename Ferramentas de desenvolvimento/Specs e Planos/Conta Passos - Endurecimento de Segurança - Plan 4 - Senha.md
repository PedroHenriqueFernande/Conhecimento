# Conta Passos - Endurecimento de Segurança - Plan 4 - Senha

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma política única para toda senha nova ou trocada: no mínimo 10 caracteres, com letra e número, e no máximo 72 bytes. Ela vale no backend (cadastro e reset, que também atende o definir-senha) e num espelho no frontend com as mensagens de C6. O login continua aceitando qualquer senha não vazia, para que as senhas antigas de 6 caracteres sigam entrando. No cadastro, a senha é digitada duas vezes, com a conferência só no navegador (R7.2a).

**Architecture:**
- **Backend:** `password-policy.ts` é o único lugar da regra, com um schema Zod usado pelas rotas que gravam senha.
- **Frontend:** `lib/senha.ts` é o espelho, com as mesmas regras e mensagens, usado pelas três páginas. Os dois apps são pacotes separados e não compartilham código. A divergência entre eles é contida por uma tabela de casos idêntica nos dois testes.

**Tech Stack:** Fastify 5.12 / TypeScript / Zod 4 / Vitest 4 (Railway); Next.js 16 / React 19 / Tailwind 4 (Vercel).

**Spec:** `C:\Desenvolvimento\Ferramentas de desenvolvimento\Specs e Planos\Conta Passos - Endurecimento de Segurança - Spec.md`, F7 depois da emenda E9 (R7.1 a R7.3, R7.2a da emenda E10, R7.26, aceites a, b e c), C6 (política de senha, senha longa e senhas diferentes) e seção 9 (F7). Sem MFA (D14, E9).

**Repositório:** `C:\Users\pedro\Documents\GitHub\ContaPassos` (branch `main`, base `6da2b1a`).

---

## Regras de execução

- **Sem commits nem staging** pelos agentes. O "Commit sugerido" é só agrupamento, e o Pedro commita quando pedir.
- **Ciclo:** o Implementador executa; o Revisor faz conformidade e qualidade numa passagem; as correções voltam ao Implementador. Achado de planejamento vai ao Arquiteto.
- **Trabalhar na `main` local, sem worktree.**
- **Sem migration**, sem `prisma db push`. `BackEnd/.env.main` é só leitura, e nenhum agente roda nada contra produção.
- Interface sem travessão. Tailwind só com classes estáticas. Mensagens de C6, literais.

## Ordem e dependências

- O Plan 4 é independente da Etapa 4 do Plan 2 e das Etapas 3 e 4 do Plan 3, sem sobreposição de linhas (ver a resposta 1).
- **Ordem recomendada:**
  1. Plan 4 (agora);
  2. Plan 2, Etapa 4 (a partir de 15/12 18:06);
  3. Plan 3, Etapa 3, cuja Task 17 já usa o schema deste Plan (delta à parte);
  4. Plan 3, Etapa 4.
- Se o Plan 4 atrasar e a Etapa 3 do Plan 3 vier antes, a Task 17 volta ao texto original (mínimo de 10 caracteres). O delta só se aplica com o Plan 4 já na `main`.

## Baseline

Registrada na Task 1:
- Backend: `npx tsc --noEmit -p tsconfig.json`, `npm test` (anotar o total).
- Frontend: `npx tsc --noEmit`, `npm test`, `npx eslint` (anotar erros e avisos).
- Integração em Docker: o procedimento e o critério do Plan 1 (`BackEnd/logs/integracao/baseline-fails.txt`, 262 FAIL; `comm -13` vazio).

## Mapa de arquivos

| Arquivo | Responsabilidade da mudança |
|---|---|
| `BackEnd/src/modules/auth/password-policy.ts` (novo) | regra única da senha nova e mensagens C6 |
| `BackEnd/src/modules/auth/auth.routes.ts` | cadastro e reset usam a política; login limita a 1.024 caracteres |
| `frontEnd/src/lib/senha.ts` (novo) | espelho da regra e das mensagens |
| `frontEnd/src/app/cadastro/page.tsx` | validação e dica com a política; campo "Confirmar senha" (R7.2a) |
| `frontEnd/src/app/reset-password/page.tsx`, `frontEnd/src/app/definir-senha/page.tsx` | validação e checklist com a política; mensagem de senhas diferentes vinda da constante |
| `frontEnd/src/app/cadastro/__tests__/cadastro-confirmar-senha.test.tsx` (novo) | comportamento da confirmação no cadastro |
| `frontEnd/src/components/auth/LoginForm.tsx` | apagado: componente sem uso (decisão do Pedro, 14/12/2026) |

---

# ETAPA ÚNICA: Política de senha (F7) (publicável sozinha)

### Task 1: Registrar a baseline

**Files:** nenhuma alteração.

- [x] **Step 1:** Backend: `npx tsc --noEmit -p tsconfig.json && npm test`. Expected: exit 0. Anotar o total.
- [x] **Step 2:** Frontend: `npx tsc --noEmit && npm test && npx eslint 2>&1 | tail -3`. Expected: anotar.
- [x] **Step 3:** Integração em Docker (procedimento do Plan 1). Expected: `comm -13` vazio.

### Task 2: Política única no backend (R7.1)

**Files:**
- Create: `BackEnd/src/modules/auth/password-policy.ts`
- Test: `BackEnd/src/modules/auth/__tests__/password-policy.test.ts`

- [x] **Step 1: Teste que falha.** A tabela `CASOS` é a mesma do teste do frontend (Task 4); mudar uma exige mudar a outra.
  ```ts
  import { describe, expect, it } from 'vitest';
  import { MENSAGEM_POLITICA_SENHA, MENSAGEM_SENHA_LONGA, senhaNovaSchema } from '../password-policy.js';

  // Mesma tabela de frontEnd/src/lib/__tests__/senha.test.ts.
  const CASOS: Array<[string, string, string | null]> = [
    ['8 caracteres', 'abc12345', MENSAGEM_POLITICA_SENHA],
    ['sem número', 'abcdefghij', MENSAGEM_POLITICA_SENHA],
    ['sem letra', '1234567890', MENSAGEM_POLITICA_SENHA],
    ['mínimo válido', 'abcdefghi1', null],
    ['letra acentuada conta como letra', 'ãçéíõúâêô1', null],
    ['72 bytes', `${'a'.repeat(71)}1`, null],
    ['73 bytes (acento ocupa 2)', `${'a'.repeat(70)}1é`, MENSAGEM_SENHA_LONGA],
  ];

  describe('política de senha nova (R7.1, aceite F7 a)', () => {
    it.each(CASOS)('%s', (_nome, senha, esperado) => {
      const r = senhaNovaSchema.safeParse(senha);
      if (esperado === null) expect(r.success).toBe(true);
      else { expect(r.success).toBe(false); expect(r.error!.issues[0].message).toBe(esperado); }
    });
    it('mensagens literais de C6, sem travessão', () => {
      expect(MENSAGEM_POLITICA_SENHA).toBe('A senha deve ter pelo menos 10 caracteres, com pelo menos uma letra e um número.');
      expect(MENSAGEM_SENHA_LONGA).toBe('A senha é longa demais. Use no máximo 72 caracteres, evitando acentos e emojis.');
      expect(`${MENSAGEM_POLITICA_SENHA}${MENSAGEM_SENHA_LONGA}`).not.toMatch(/[\u2013\u2014]/);
    });
  });
  ```
- [x] **Step 2:** `npx vitest run src/modules/auth/__tests__/password-policy.test.ts`. Expected: FAIL (o módulo não existe).
- [x] **Step 3: Implementar:**
  ```ts
  // BackEnd/src/modules/auth/password-policy.ts
  import { z } from 'zod';

  /**
   * Política única da senha nova ou trocada (Spec F7.1, R7.1).
   * - Usada por toda rota que GRAVA senha: hoje o cadastro e o /reset-password, que também atende o definir-senha.
   *   Qualquer rota futura de troca de senha deve usar este mesmo schema.
   * - O login NÃO usa esta política: senhas antigas (mínimo 6) continuam válidas e não há troca forçada (R7.3).
   * - Espelho no frontend: frontEnd/src/lib/senha.ts. As duas regras e as mensagens mudam juntas.
   */
  export const SENHA_MIN_CARACTERES = 10;
  /** O bcrypt ignora o que passa de 72 bytes; acima disso, a parte final da senha não protegeria nada. */
  export const SENHA_MAX_BYTES = 72;
  export const MENSAGEM_POLITICA_SENHA = 'A senha deve ter pelo menos 10 caracteres, com pelo menos uma letra e um número.';
  export const MENSAGEM_SENHA_LONGA = 'A senha é longa demais. Use no máximo 72 caracteres, evitando acentos e emojis.';

  const bytesUtf8 = (senha: string) => new TextEncoder().encode(senha).length;
  /** Caracteres contados por code point, para que emoji ou acento não contem em dobro. */
  const cumprePolitica = (senha: string) =>
    [...senha].length >= SENHA_MIN_CARACTERES && /\p{L}/u.test(senha) && /[0-9]/.test(senha);

  export const senhaNovaSchema = z.string()
    .refine(cumprePolitica, MENSAGEM_POLITICA_SENHA)
    .refine((senha) => bytesUtf8(senha) <= SENHA_MAX_BYTES, MENSAGEM_SENHA_LONGA);
  ```
  Se o Zod 4 instalado não aceitar uma string como segundo argumento de `refine`, usar `{ error: MENSAGEM }` e registrar no relatório.
- [x] **Step 4:** Rodar. Expected: PASS.

### Task 3: Rotas do backend (R7.1, R7.3; aceites F7 a e b)

**Files:**
- Modify: `BackEnd/src/modules/auth/auth.routes.ts` (linhas 92, 125 e 970-977)
- Test: `BackEnd/src/modules/auth/__tests__/politica-senha.integration.test.ts` (novo)

- [x] **Step 1: Teste de integração que falha.**
  - Usa `app`, `chamar`, `criarUsuario`, `db` e `limparFixtures` de `../../pedidos/__tests__/pedido-acesso.fixtures.js`, no padrão de `pedido-acesso.integration.test.ts`: `app.ready()` no `beforeAll`; `limparFixtures()`, `app.close()` e `disconnectDatabase()` no `afterAll`.
  - Cadastro, com corpo só `{ senha }`. O Zod devolve as falhas de todos os campos, e o teste olha só o detalhe `senha`:
  ```ts
  const detalheSenha = (body: any) => (body.details ?? []).find((d: { path: unknown[] }) => d.path[0] === 'senha');
  it.each(['abc12345', 'abcdefghij', '1234567890'])('cadastro recusa %s com a mensagem de C6', async (senha) => {
    const r = await chamar('POST', '/api/auth/cadastro', { payload: { senha } });
    expect(r.status).toBe(400);
    expect(detalheSenha(r.body)?.message).toBe(MENSAGEM_POLITICA_SENHA);
  });
  it('cadastro recusa 73 bytes', async () => {
    const r = await chamar('POST', '/api/auth/cadastro', { payload: { senha: `${'a'.repeat(70)}1é` } });
    expect(detalheSenha(r.body)?.message).toBe(MENSAGEM_SENHA_LONGA);
  });
  it('cadastro aceita abcdefghi1 (nenhuma falha no campo senha)', async () => {
    const r = await chamar('POST', '/api/auth/cadastro', { payload: { senha: 'abcdefghi1' } });
    expect(detalheSenha(r.body)).toBeUndefined();
  });
  ```
  - Reset, com token inválido, porque a política é conferida antes do token:
    - `abc12345`, `abcdefghij` e `1234567890`: 400 e `body.error === MENSAGEM_POLITICA_SENHA`;
    - 73 bytes: `MENSAGEM_SENHA_LONGA`;
    - `abcdefghi1`: a resposta **não** é nenhuma das duas mensagens. É o erro de token inválido do serviço; anotar o status e a mensagem reais no relatório.
  - Login, aceite (b):
    - `const u = await criarUsuario('ATLETA'); await db.usuario.update({ where: { id: u.id }, data: { senha: await hashPassword('abc123') } });`;
    - ler o e-mail com `db.usuario.findUniqueOrThrow`;
    - `POST /api/auth/login` com `{ email, senha: 'abc123' }`: 200 e `set-cookie` com o cookie de acesso (`cookiesDaResposta`);
    - `POST /api/auth/login` com senha de 1.025 caracteres: 400;
    - com 1.024 caracteres (errada): 401.
- [x] **Step 2:** Rodar só este arquivo no Docker:
  ```bash
  docker compose -f ../docker-compose.yml -p contapassos-test --profile test run --rm --build integration-test npx vitest run --config vitest.integration.config.ts src/modules/auth/__tests__/politica-senha.integration.test.ts
  ```
  Expected: FAIL nos casos da política e no limite de 1.024.
- [x] **Step 3: Implementar** em `auth.routes.ts`, importando `senhaNovaSchema` de `./password-policy.js`:
  - linha 92: `senha: senhaNovaSchema,`;
  - linha 125: `senha: z.string().min(1, 'Senha é obrigatória').max(1024),`;
  - `/reset-password` (linhas 970-977): `const schema = z.object({ token: z.string().min(1, 'Token é obrigatório'), novaSenha: senhaNovaSchema });`. O tratamento atual (`error.issues[0].message`) já devolve a mensagem de C6.
  - `password-reset.service.ts` não muda: ele recebe a senha já validada pela rota, e o `/reset-password` é o único chamador. Conferir com `grep -rn "resetPassword(" src --include=*.ts | grep -v __tests__`. Expected: só `auth.routes.ts`.
- [x] **Step 4:** Rodar o Step 2 de novo, mais `npx tsc --noEmit -p tsconfig.json && npm test`. Expected: PASS. Se um teste existente usar senha fraca em cadastro ou reset como dado válido, trocar o dado do teste por `abcdefghi1` e listar no relatório. O caso `novaSenha: 'fraca'` em `http-rate-limit.service.test.ts:268` é intencional e continua.
- [ ] **Commit sugerido (Tasks 2 e 3):** `Fix: Politica unica de senha no cadastro e no reset`

### Task 4: Espelho no frontend (R7.2)

**Files:**
- Create: `frontEnd/src/lib/senha.ts`
- Test: `frontEnd/src/lib/__tests__/senha.test.ts`

- [x] **Step 1: Teste que falha.** A tabela `CASOS` é idêntica à da Task 2, e o teste chama `erroDaSenhaNova` e compara com as mesmas constantes.
  ```ts
  import { describe, expect, it } from 'vitest';
  import { criteriosDaSenha, erroDaConfirmacao, erroDaSenhaNova, MENSAGEM_POLITICA_SENHA, MENSAGEM_SENHA_LONGA, MENSAGEM_SENHAS_DIFERENTES } from '../senha';

  // Mesma tabela de BackEnd/src/modules/auth/__tests__/password-policy.test.ts.
  const CASOS: Array<[string, string, string | null]> = [ /* os mesmos 7 casos da Task 2 */ ];

  describe('espelho da política de senha (R7.2)', () => {
    it.each(CASOS)('%s', (_nome, senha, esperado) => { expect(erroDaSenhaNova(senha)).toBe(esperado); });
    it('critérios para a checklist das páginas', () => {
      expect(criteriosDaSenha('abc')).toEqual({ tamanho: false, letra: true, numero: false, dentroDoLimite: true });
      expect(criteriosDaSenha('abcdefghi1')).toEqual({ tamanho: true, letra: true, numero: true, dentroDoLimite: true });
    });
    it('mensagens iguais às de C6', () => {
      expect(MENSAGEM_POLITICA_SENHA).toBe('A senha deve ter pelo menos 10 caracteres, com pelo menos uma letra e um número.');
      expect(MENSAGEM_SENHA_LONGA).toBe('A senha é longa demais. Use no máximo 72 caracteres, evitando acentos e emojis.');
      expect(MENSAGEM_SENHAS_DIFERENTES).toBe('As senhas estão diferentes.');
    });
    it('confirmação: igualdade exata (R7.2a)', () => {
      expect(erroDaConfirmacao('abcdefghi1', 'abcdefghi1')).toBeNull();
      expect(erroDaConfirmacao('abcdefghi1', 'abcdefghi2')).toBe(MENSAGEM_SENHAS_DIFERENTES);
      expect(erroDaConfirmacao('Abcdefghi1', 'abcdefghi1')).toBe(MENSAGEM_SENHAS_DIFERENTES);
      expect(erroDaConfirmacao('abcdefghi1', 'abcdefghi1 ')).toBe(MENSAGEM_SENHAS_DIFERENTES);
      expect(erroDaConfirmacao('abcdefghi1', '')).toBe(MENSAGEM_SENHAS_DIFERENTES);
    });
  });
  ```
  No arquivo, escrever os 7 casos por extenso, copiados da Task 2.
- [x] **Step 2:** `npx vitest run src/lib/__tests__/senha.test.ts`. Expected: FAIL.
- [x] **Step 3: Implementar:**
  ```ts
  // frontEnd/src/lib/senha.ts
  /**
   * Espelho da política de senha do backend (BackEnd/src/modules/auth/password-policy.ts, Spec R7.1 e R7.2).
   * As regras e as mensagens mudam juntas nos dois arquivos. Os testes dos dois usam a mesma tabela de casos.
   * Vale só para senha nova ou trocada. O login aceita qualquer senha não vazia.
   * A confirmação digitada (R7.2a) existe só aqui; o backend não a recebe.
   */
  export const SENHA_MIN_CARACTERES = 10;
  export const SENHA_MAX_BYTES = 72;
  export const MENSAGEM_POLITICA_SENHA = "A senha deve ter pelo menos 10 caracteres, com pelo menos uma letra e um número.";
  export const MENSAGEM_SENHA_LONGA = "A senha é longa demais. Use no máximo 72 caracteres, evitando acentos e emojis.";
  export const MENSAGEM_SENHAS_DIFERENTES = "As senhas estão diferentes.";

  export function criteriosDaSenha(senha: string) {
    return {
      tamanho: [...senha].length >= SENHA_MIN_CARACTERES,
      letra: /\p{L}/u.test(senha),
      numero: /[0-9]/.test(senha),
      dentroDoLimite: new TextEncoder().encode(senha).length <= SENHA_MAX_BYTES,
    };
  }

  /** Mensagem de C6 para a primeira regra violada, ou null se a senha pode ser gravada. */
  export function erroDaSenhaNova(senha: string): string | null {
    const c = criteriosDaSenha(senha);
    if (!c.tamanho || !c.letra || !c.numero) return MENSAGEM_POLITICA_SENHA;
    if (!c.dentroDoLimite) return MENSAGEM_SENHA_LONGA;
    return null;
  }

  /** Confirmação da senha (R7.2a). Igualdade exata: é o valor de `senha` que vai para a API. */
  export function erroDaConfirmacao(senha: string, confirmacao: string): string | null {
    return senha === confirmacao ? null : MENSAGEM_SENHAS_DIFERENTES;
  }
  ```
- [x] **Step 4:** Rodar. Expected: PASS.

### Task 5: Páginas e formulário (R7.2, R7.2a, R7.3, R7.26)

**Files:**
- Modify:
  - `frontEnd/src/app/cadastro/page.tsx` (linhas 126-139, 235-236 e o bloco 529-557);
  - `frontEnd/src/app/reset-password/page.tsx` (linhas 110-112 e 199-201);
  - `frontEnd/src/app/definir-senha/page.tsx` (linhas 47-49 e 205-207);
- Delete: `frontEnd/src/components/auth/LoginForm.tsx` (sem importador; decisão do Pedro).
- Create: `frontEnd/src/app/cadastro/__tests__/cadastro-confirmar-senha.test.tsx`

Em reset e definir-senha são só trocas de lógica e de texto, cobertas pelo teste da Task 4, mais `tsc`, `build` e a conferência manual. O cadastro ganha um campo; o comportamento dele é coberto por um teste de componente (padrão de `src/app/atleta/perfil/__tests__/perfil-excluir-conta.test.tsx`), só com classes e tokens que já existem (`authInputWrapError` de `AuthShell.tsx:40`).

- [x] **Step 1a: Teste do cadastro que falha.** `src/app/cadastro/__tests__/cadastro-confirmar-senha.test.tsx`:
  ```tsx
  // @vitest-environment happy-dom
  import type { ReactNode } from "react";
  import { afterEach, describe, expect, it, vi } from "vitest";
  import { cleanup, fireEvent, render, screen } from "@testing-library/react";

  vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
  vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ setUser: vi.fn() }) }));
  vi.mock("@/components/Header", () => ({ default: () => null }));
  vi.mock("@/components/Footer", () => ({ default: () => null }));
  vi.mock("next/link", () => ({ default: ({ children, href }: { children: ReactNode; href: string }) => <a href={href}>{children}</a> }));
  // Outros mocks que a página exigir ao renderizar, no mesmo padrão. Nenhum fetch é esperado no passo 1.

  import CadastroPage from "../page";

  const fetchSpy = vi.spyOn(globalThis, "fetch");
  afterEach(() => { cleanup(); sessionStorage.clear(); localStorage.clear(); fetchSpy.mockReset(); });

  function preencherPasso1(senha: string, confirmacao: string) {
    render(<CadastroPage />);
    const mudar = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
    mudar("Nome completo", "Ana Teste"); mudar("E-mail", "ana@example.com"); mudar("CPF", "529.982.247-25");
    mudar("WhatsApp", "(61) 99999-9999"); mudar("Data de nascimento", "1990-01-01"); mudar("Gênero", "F");
    mudar("Senha", senha); mudar("Confirmar senha", confirmacao);
    fireEvent.click(document.getElementById("termos")!);
    return screen.getByLabelText("Confirmar senha") as HTMLInputElement;
  }
  const continuar = () => fireEvent.click(screen.getByRole("button", { name: /Continuar$/ }));

  describe("cadastro: confirmação da senha (R7.2a)", () => {
    it("diferentes: não avança, mostra a mensagem junto ao campo e foca nele", () => {
      const campo = preencherPasso1("abcdefghi1", "abcdefghi2");
      continuar();
      expect(campo.getAttribute("aria-invalid")).toBe("true");
      expect(campo.getAttribute("aria-describedby")).toContain("confirmar-senha-erro");
      expect(document.getElementById("confirmar-senha-erro")?.textContent).toBe("As senhas estão diferentes.");
      expect(document.activeElement).toBe(campo);
      expect(screen.queryByLabelText("CEP")).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
    });
    it("ao sair do campo diferente mostra; ao corrigir some", () => {
      const campo = preencherPasso1("abcdefghi1", "abc");
      expect(document.getElementById("confirmar-senha-erro")).toBeNull();
      fireEvent.blur(campo);
      expect(document.getElementById("confirmar-senha-erro")).not.toBeNull();
      fireEvent.change(campo, { target: { value: "abcdefghi1" } });
      expect(document.getElementById("confirmar-senha-erro")).toBeNull();
      expect(campo.getAttribute("aria-invalid")).toBeNull();
    });
    it("sair do campo vazio não mostra erro", () => {
      const campo = preencherPasso1("abcdefghi1", "");
      fireEvent.blur(campo);
      expect(document.getElementById("confirmar-senha-erro")).toBeNull();
    });
    it("iguais: avança para o endereço", () => {
      preencherPasso1("abcdefghi1", "abcdefghi1");
      continuar();
      expect(screen.getByLabelText("CEP")).toBeTruthy();
    });
  });
  ```
  Rodar `npx vitest run src/app/cadastro/__tests__/cadastro-confirmar-senha.test.tsx`. Expected: FAIL, porque o campo "Confirmar senha" não existe. Se o nome acessível do botão de envio não bater com `/Continuar$/`, ajustar só o seletor e anotar no relatório.
- [x] **Step 1b: Cadastro:**
  - linhas 235-236 viram `const erroSenha = erroDaSenhaNova(formData.senha); if (erroSenha) { setError(erroSenha); return; }`;
  - logo depois: `if (erroDaConfirmacao(formData.senha, confirmarSenha)) { setConfirmacaoTocada(true); setError(""); confirmarSenhaRef.current?.focus(); return; }`. Sem banner no topo: a mensagem fica só junto ao campo;
  - estado novo, **fora do `formData`**, para nunca entrar no corpo da API: `confirmarSenha`, `confirmacaoTocada`, `showConfirmar` (`useState`) e `confirmarSenhaRef` (`useRef<HTMLInputElement>(null)`);
  - derivado por render, sem estado de erro próprio: `const erroConfirmacao = confirmacaoTocada ? erroDaConfirmacao(formData.senha, confirmarSenha) : null;`
  - bloco 497-557, nova disposição do passo 1 (decisão do Pedro, 14/12/2026), sempre com `grid grid-cols-1 sm:grid-cols-2 gap-4`:
    1. **Nome completo | E-mail** (o Nome deixa de ocupar a linha inteira);
    2. **CPF | Gênero**;
    3. **Senha | Confirmar senha**, com a dica desktop `senha-dica` (`sm:col-span-2`) mantida abaixo;
    4. **WhatsApp | Data de nascimento** (sem mudança).

    Os campos só mudam de lugar: `id`, `name`, máscaras, `aria-*` e handlers continuam iguais. No celular (uma coluna) a ordem fica Nome, E-mail, CPF, Gênero, Senha, Confirmar senha, WhatsApp e Data de nascimento;
  - campo Senha: acrescentar `autoComplete="new-password"` e tirar `tabIndex={-1}` do botão olho;
  - campo novo, com os tokens existentes:
    ```tsx
    <div>
      <label htmlFor="confirmarSenha" className={labelCls}>Confirmar senha</label>
      <div className={erroConfirmacao ? authInputWrapError : inputWrap}>
        <input id="confirmarSenha" ref={confirmarSenhaRef} type={showConfirmar ? "text" : "password"} autoComplete="new-password" required
          value={confirmarSenha}
          onChange={(e) => { setConfirmarSenha(e.target.value); setError(""); }}
          onBlur={() => { if (confirmarSenha) setConfirmacaoTocada(true); }}
          aria-invalid={erroConfirmacao ? true : undefined}
          aria-describedby={erroConfirmacao ? "confirmar-senha-erro" : undefined}
          className={inputInner} placeholder="Repita a senha" />
        <button type="button" onClick={() => setShowConfirmar(v => !v)} className={/* mesma string estática do botão da senha */}
          aria-label={showConfirmar ? "Ocultar confirmação da senha" : "Mostrar confirmação da senha"}>
          {showConfirmar ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {erroConfirmacao && <p id="confirmar-senha-erro" role="alert" className="mt-1 text-[11px] font-semibold text-red-500">{erroConfirmacao}</p>}
    </div>
    ```
    O campo não tem `name`, então não passa pelo `handleChange`. Não bloquear colar: gerenciadores de senha dependem disso;
  - as duas dicas "Use ao menos 8 caracteres." (linhas 541 e 555) passam a `{MENSAGEM_POLITICA_SENHA}`. A dica do desktop mantém `id="senha-dica"`;
  - importar `erroDaSenhaNova`, `erroDaConfirmacao` e `MENSAGEM_POLITICA_SENHA` de `@/lib/senha`, e `authInputWrapError` de `@/components/auth/AuthShell`.
- [x] **Step 1c:** rodar o teste do Step 1a. Expected: PASS. Depois, `sed -n '/JSON.stringify({/,/}),/p' src/app/cadastro/page.tsx | grep -c -i confirmar`. Expected: `0`.
- [x] **Step 2: Reset e definir-senha:**
  - em cada `validar()`, as três linhas de tamanho, letra e número viram `const erro = erroDaSenhaNova(novaSenha); if (erro) return erro;`, e a conferência de senhas diferentes fica depois;
  - nas listas de critérios, `novaSenha.length >= 10`, `/[a-zA-Z]/.test(novaSenha)` e `/[0-9]/.test(novaSenha)` passam a `criteriosDaSenha(novaSenha).tamanho`, `.letra` e `.numero`, calculados uma vez por render (`const criterios = criteriosDaSenha(novaSenha);`);
  - os rótulos ficam como estão;
  - o medidor de força (`pts`, linhas 189-194 e 117-122) também passa a usar `criterios` nos três primeiros pontos; o ponto de caractere especial continua igual;
  - as mensagens "As senhas não coincidem" passam ao texto novo "As senhas estão diferentes." (decisão do Pedro) e à constante (reset: `validar()` na linha 113 e o parágrafo `confirmar-erro`; definir-senha: linhas 50 e 242) passam a `{MENSAGEM_SENHAS_DIFERENTES}` / `return MENSAGEM_SENHAS_DIFERENTES`. O momento em que o erro aparece nessas telas não muda.
- [x] **Step 3: apagar `frontEnd/src/components/auth/LoginForm.tsx`** (R7.3, decisão do Pedro). Antes, confirmar que não tem importador: `grep -rn "LoginForm" src` só pode achar o próprio arquivo. Se ele for o único usuário de alguma dependência ou helper, listar no relatório sem apagar mais nada.
- [x] **Step 4:** `grep -rn "6 caracteres\|length < 6\|\[a-zA-Z\]" src/app/cadastro src/app/reset-password src/app/definir-senha src/components/auth`. Expected: vazio. E `grep -rn "não coincidem\|senhas estão diferentes" src/app src/components`. Expected: vazio (o texto só existe em `src/lib/senha.ts`).
- [x] **Step 5:** Frontend: `npx tsc --noEmit && npm test && npm run build && npx eslint 2>&1 | tail -3`. Expected: verde, sem erro novo de lint.
- [ ] **Step 6: Conferência manual** (`npm run dev` nos dois apps, perfil local):
  - cadastro com `abc12345` mostra a mensagem de C6 e não envia;
  - `/reset-password` com um token local válido e `abcdefghij` mostra a mensagem, e com `abcdefghi1` conclui;
  - o checklist marca letra para `ã`;
  - cadastro com senhas diferentes: ao sair da confirmação aparece "As senhas estão diferentes.", que some ao corrigir; Continuar não avança e põe o foco na confirmação;
  - Tab passa por Senha, botão, Confirmar senha e botão; com o Narrador ou o NVDA, o campo é anunciado como inválido junto com a mensagem;
  - em 375 px, sem rolagem horizontal, com os campos empilhados na ordem Nome, E-mail, CPF, Gênero, Senha, Confirmar senha, WhatsApp e Data de nascimento; no desktop, os pares Nome | E-mail, CPF | Gênero, Senha | Confirmar senha.

  Anotar no relatório.
- [ ] **Commit sugerido (Tasks 4 e 5):** `Fix: Paginas de senha usam a politica unica`

### Task 6: Verificação da etapa

- [x] **Step 1:** Backend: `npx tsc --noEmit -p tsconfig.json && npm test && npm run build`. Expected: verde.
- [x] **Step 2:** Integração em Docker, completa. Expected: `comm -13` vazio; total igual mais os testes novos.
- [x] **Step 3:** Frontend: igual à Task 5, Step 5.
- [x] **Step 4: Relatório:**
  - arquivos;
  - testes novos;
  - saída do `comm`;
  - mensagem real do reset com token inválido (Task 3);
  - conferência manual (Task 5, Step 6).

**Checklist do Pedro**

Antes do deploy:
1. Nenhuma variável e nenhuma migration.
2. Commits na ordem: primeiro o do frontend (Tasks 4 e 5), esperar a Vercel publicar; depois o do backend (Tasks 2 e 3).
   - Na ordem inversa, por alguns minutos, o cadastro antigo aceitaria uma senha de 6 a 9 caracteres no navegador, e o backend novo recusaria com "Dados inválidos" genérico.
   - O frontend novo com o backend antigo é inofensivo, porque o navegador fica mais rígido que o servidor.

Depois do deploy:
3. Cadastro com `abc12345`: aparece "A senha deve ter pelo menos 10 caracteres, com pelo menos uma letra e um número."
4. Cadastro com senhas diferentes: aparece "As senhas estão diferentes." junto à confirmação e o formulário não avança. Com senhas iguais, segue normalmente.
5. "Esqueci minha senha" numa conta de teste: a senha nova com 10 caracteres, letra e número funciona e já autentica.
6. Login com uma conta antiga de senha curta, se houver uma de teste: entra normalmente.
7. `/dev/errors`: nenhum erro novo em `/api/auth/cadastro` nem em `/api/auth/reset-password`.

**Rollback:** redeploy anterior (Vercel e Railway). Nenhum dado é alterado; as senhas gravadas com a política nova continuam válidas no código antigo.

---

## Self-review: cobertura da Spec

| Requisito | Task |
|---|---|
| R7.1 (schema único, cadastro e reset/definir-senha, regra documentada no arquivo) | 2, 3 |
| R7.2 (espelho no frontend, três páginas, mensagens C6) | 4, 5 |
| R7.3 (login sem mínimo, `LoginForm` apagado, limite de 1.024, sem troca forçada) | 3, 5 |
| R7.26 (Tailwind estático, tokens existentes, sem travessão) | 5 (nenhuma classe nova; teste de travessão nas mensagens) |
| Aceite F7 (a) | 2 (unidade), 3 (rotas), 4 (espelho) |
| Aceite F7 (b) | 3 (login com `abc123`) |
| R7.2a (confirmação no cadastro, só frontend) | 4 (helper), 5 (campo e teste de componente) |
| Aceite F7 (c) | 5 (teste de componente; Step 1c, corpo sem a confirmação) |
| C6 (política, senha longa e senhas diferentes) | 2, 4 |
| Seção 9, F7 (política, incluindo 72 bytes, nos dois lados; integração de cadastro, reset e login antigo) | 2, 3, 4 |

- Riscos e testes:
  - divergência entre backend e frontend: tabela de casos idêntica;
  - senha antiga bloqueada: teste de login com `abc123`;
  - truncamento do bcrypt: limite de 72 bytes;
  - corpo abusivo no login: limite de 1.024;
  - confirmação vazando para a API: estado fora do `formData` e a conferência do Step 1c.
- Sem dependência nova.

## Fechamento

Ao concluir, registrar:
- as saídas do relatório da Task 6;
- o `LoginForm.tsx` apagado (decisão do Pedro).

---

## Decisões fora da Spec

- "Letra" é qualquer letra Unicode (`\p{L}`), então `ã` e `ç` contam. "Número" é um dígito de `0` a `9`. Hoje o reset aceita só `[a-zA-Z]`; a mudança é mais permissiva.
- O tamanho é contado por code point (`[...senha].length`), e o limite de 72 é contado em bytes UTF-8, com `TextEncoder` nos dois apps.
- Uma única mensagem de C6 cobre as três regras (tamanho, letra, número), e a de senha longa vem depois.
- As dicas do cadastro ("Use ao menos 8 caracteres.", que já estava errada) passam a mostrar a própria mensagem de C6. Nenhum texto novo.
- O limite de 1.024 no login responde com o 400 padrão de validação.
- `password-reset.service.ts` não revalida: a única entrada é a rota, já validada. A Task 3 confere isso com `grep`.
- As rotas de prova e de reautenticação (`identity.routes.ts:107,127`, `max(200)`) não mudam, porque não gravam senha.
- Ordem de publicação: frontend primeiro, backend depois.
- O seed passa a usar o schema único (delta do Plan 3).
- A confirmação aparece ao sair do campo preenchido ou ao tentar avançar, não durante a digitação, e fica só junto ao campo (sem o banner do topo).
- Os dois botões de mostrar senha têm estado e rótulo próprios e são alcançáveis por teclado (sai o `tabIndex={-1}` do botão da senha).
- Nova disposição do passo 1 do cadastro, definida pelo Pedro: Nome | E-mail, CPF | Gênero, Senha | Confirmar senha.
- Reset e definir-senha só trocam o texto pela constante (ganha ponto final); o momento de exibição continua o atual.

## Decisões do Pedro (14/12/2026)

1. **`LoginForm.tsx` apagado** (código morto, sem importador).
2. **Letras acentuadas contam como letra** na política (`\p{L}`; por exemplo `ãçéíõúâêô1` é aceita).
3. **Layout do passo 1 do cadastro:** Nome | E-mail, CPF | Gênero, Senha | Confirmar senha, WhatsApp | Data de nascimento.
4. **Mensagem de senhas diferentes:** "As senhas estão diferentes.", nas três telas (cadastro, reset e definir-senha).
5. **Plan 4 aprovado** com esses ajustes.

Pendências do Pedro: publicar na ordem do checklist e fazer as conferências pós-deploy. Nada em variáveis, R2 ou banco.
