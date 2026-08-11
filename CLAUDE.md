# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Comandos

```bash
npm run dev          # dev server (porta 3000)
npm run build        # build de produção (Turbopack) — inclui typecheck
npm test             # vitest run — todas as suítes em lib/__tests__/
npx vitest run lib/__tests__/format.test.ts   # uma suíte só
npm run lint         # eslint
npx tsc --noEmit     # typecheck isolado
```

Vitest: `vitest.config.ts` cria um alias que substitui `server-only` por um stub (`lib/__tests__/server-only-stub.ts`) — por isso módulos server-only com lógica pura são testáveis. Testes usam imports relativos (sem `@/`).

## O que é o projeto

Site de chá de casa nova (pt-BR, mobile-first) com dois lados no mesmo app Next.js 16 (App Router):

- **Convidado** (`/` → `/convite` → `/presenca` → `/confirmacao`): entra pelo link único do convite (`/c/<slug>`), vê as infos do evento, confirma presença pelo seu convite (grupo) e escolhe presentes com limite de vagas invisível. `/presentes` não faz mais parte do caminho obrigatório — chega-se a ele pela prévia da home logada (`components/guest/gift-preview.tsx` em `/convite`), pelo card de PIX (`pix-card.tsx`), pela confirmação, pelo resumo (`/presentes/resumo`) e pelo **link direto divulgável** `/presentes`, que sem sessão cai em `/?destino=presentes` — a home mostra ali a mensagem editável do gate (`site_texts.gift_gate_message`) em vez do texto padrão de busca.
- **Admin** (`/admin`, senha única bcrypt): rotas em `app/admin/(painel)/` com abas; CRUD de convites/convidados, presentes/categorias (upload de imagem), configurações do evento/textos/fotos/favicon, dashboard.

Deploy: Vercel, push na `main` vai direto para produção. Banco: Supabase remoto (projeto `cha-de-casa-nova`, ref `zjzodfjjkbirloqejycf`).

## Arquitetura — o que não é óbvio lendo um arquivo só

**Modelo de segurança: RLS deny-all + acesso exclusivamente server-side.** Todas as tabelas têm RLS habilitado sem nenhuma policy; as chaves públicas não leem nada. TODO acesso a dados passa por `createAdminClient()` (`lib/supabase/admin.ts`, secret key, `import "server-only"`) em Server Components e Server Actions. Os clients de `lib/supabase/client.ts`/`server.ts` (publishable key) existem mas não são usados pelo fluxo atual. Nunca importe o admin client em código de cliente.

**Sessões próprias, sem Supabase Auth.** `lib/session-core.ts` tem o esquema puro (HMAC-SHA256, token `payload.expiry.sig`, testável); `lib/session.ts` (cookie `invite_session`, payload = UUID do convite (`guest_groups.id`), 30 dias) e `lib/admin-session.ts` (cookie `admin_session`, payload literal `"admin"`, 7 dias) o embrulham. Ambos usam o mesmo `SESSION_SECRET`. Páginas protegidas chamam `requireInvite()` (`lib/guest-data.ts`) ou `requireAdmin()` (`lib/admin-data.ts`) no topo — não há middleware.

**Convites (não "grupos").** `guest_groups` é, conceitualmente, a tabela de convites: todo convidado tem `group_id` NOT NULL com `on delete cascade` (excluir convite → exclui convidados → cascade exclui seleções). Convidados não têm mais telefone; cada convite tem `slug` (not null, unique) que vira o link de entrada `/c/<slug>`. Quem entra pelo link confirma presença por todos os do mesmo convite. O form do admin envia a lista de convidados como JSON (`payload` de nomes/`removedIds`) validado por `parseConvitePayload` (`lib/admin-validate.ts`); `saveConvite` verifica ids contra o banco ANTES de qualquer escrita (guarda de mínimo 1 convidado — não enfraquecer).

**Limites de presente moram no banco.** `select_gift`/`unselect_gift` são RPCs Postgres com `select ... for update`, recebem `p_group_id` — as seleções pertencem ao convite (`gift_selections.group_id`), não ao convidado individual, e a disponibilidade é sempre calculada somando `gift_selections` (não há contador). Os NOMES das exceções são contrato com o app (`gift_sold_out`, `gift_inactive`, `gift_not_found`, `max_per_group_exceeded`, `invalid_quantity` — mapeados em `setGift` de `app/actions.ts` para toasts — os dois últimos caem no toast genérico). O convidado nunca recebe números de limite: `computeGiftAvailability(gifts, selections, groupId)` (`lib/guest-data.ts`) entrega só `maxSelectable` e esconde esgotados (exceto os que o próprio convite já tem). Execute das RPCs é revogado das chaves públicas.

**Migrations são espelho do remoto.** Cada arquivo em `supabase/migrations/` foi aplicado via MCP (`apply_migration` com `name` = filename sem extensão) e deve permanecer idêntico ao SQL remoto. Após mudar o schema: regenerar `lib/supabase/types.ts` via MCP (`generate_typescript_types`) e commitar junto. Nunca edite tipos à mão. `settings` é singleton (`id = 1`, check no banco); textos livres do site vivem em `settings.site_texts` (JSON: `couple_names`, `welcome_text`, `message`, `gift_gate_message`, `pix_message`) — todos gravados por `saveSiteTexts` e lidos por `siteText(settings, key)`.

**Actions em dois arquivos.** `app/actions.ts` = convidado (entrada pelo link `/c/[slug]` via `app/c/[slug]/route.ts`, sem login; `saveAttendance(confirmedIds, giftsOnDecline)` — confirmar grava `confirmed_at`, recusar grava `declined_at` por convidado; na recusa total do convite (ninguém confirmado), as seleções de presente só são apagadas se `giftsOnDecline === "liberar"` (o convidado escolhe entre manter e liberar antes de recusar) — o redirect é sempre para `/confirmacao`; `setGift`, `logout`). `app/admin/actions.ts` = admin (auth bcrypt, convites, presentes/categorias, upload para o bucket público `images` com URL antiga resolvida server-side, settings). Toda action admin começa com `requireAdmin()`.

**Presentes: dados puros, tela burra.** `lib/gift-types.ts` guarda `GiftView`/`GiftSection` (importáveis pelo cliente), `lib/gift-search.ts` filtra por nome e categoria, e `components/guest/gifts/` tem um componente por responsabilidade. O estado de seleção da GRADE (`/presentes`) mora todo em `use-gift-selection.ts`, que garante 1 segundo de feedback visível, faz rollback otimista com toast quando `setGift` falha e dispara um único `router.refresh()` ao fim das operações. A outra chamada de `setGift` é o `RemoveGiftButton` do resumo (`/presentes/resumo`): ele tem estado próprio, porque remove um item de uma lista renderizada no servidor em vez de editar a grade — mas reusa `MIN_FEEDBACK_MS` e `GIFT_ERROR_MESSAGES` do hook, então o piso de feedback e as mensagens de erro são os mesmos nos dois lugares. `getSelectedGifts` (`lib/guest-data.ts`) filtra `is_active` por padrão para concordar com a grade, e só o resumo passa `incluirInativos` — é a tela de edição, e a seleção de um presente desativado precisa continuar removível.

**PIX e mapa vivem em `settings`.** `pix_key`/`pix_key_type`/`pix_owner_name`/`pix_city` são gravados por `savePixSettings`, que primeiro valida e normaliza a chave por tipo em `lib/pix.ts` (`normalizePixKey` — aceita máscara, ex. CPF com pontuação, e recusa o que não dá para consertar sozinho) antes de `buildPixPayload` montar o BR Code estático (sem valor, o convidado escolhe quanto enviar). `maps_lat`/`maps_lng` são resolvidas por `lib/maps-resolve.ts` dentro de `saveEventSettings` (segue link curto do Maps, allowlist de host) ao salvar o link no admin — o convidado nunca dispara essa resolução.

**Fotos do site têm duas variantes por tela.** A capa e a foto da home são pares de *slots* (celular e desktop); o favicon é um slot único, quadrado. Todos declarados em `lib/image-crop.ts` (`CROP_TARGETS`: proporção, tamanho de saída, formato e molduras de preview) e mapeados para colunas de `settings` em `lib/site-photos.ts` (`SLOT_COLUMNS`). Cada slot é dono exclusivo de duas colunas — o recorte exibido e o original que o gerou — e por isso `deleteStorageImageIfOurs` pode apagar o arquivo antigo sem risco; "usar a mesma foto do outro slot" faz `storage.copy()` de verdade, nunca compartilha URL. O admin recorta no cliente (`components/admin/photo/`: `react-easy-crop` só para o gesto, `crop-to-blob.ts` gera o arquivo em dois estágios — reduz o original para 2400px ao escolher, recorta e codifica no formato do slot ao confirmar — WebP, menos o favicon, que sai em PNG), então nada grande trafega e o `bodySizeLimit` de 6mb sobra. O site lê pelo `<SitePhoto>` (`components/site-photo.tsx`), um `<picture>` que troca em 768px — o mesmo ponto do `md:`; enquanto uma variante estiver vazia, a outra serve as duas telas (`pickPhotoSources`). As fotos do site não aceitam URL colada: sem CORS não há recorte nem preview.

**Tema e responsividade.** Tokens em `app/globals.css` (`@theme`: `brand`, `brandsoft`, `softbg`, `ink`, `inkmuted`, `line`, `canvas`, `radius-app`; NÃO usar os tokens shadcn `primary/muted` que coexistem no arquivo) + classes `.btn-primary`, `.btn-ghost`, `.btn-back`, `.label-upper` e `.shell` (coluna 480px → `md:` 672px). Convenção: celular é o layout de referência e deve permanecer intocado — mudanças visuais de desktop só via `md:`; heros/fotos full-bleed ficam fora da `.shell`. Fontes via `next/font`: Space Grotesk (display), Manrope (corpo), Nunito Sans (labels).

**Env** (`.env.local`, nunca commitado; espelhado na Vercel): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SESSION_SECRET`. Upload usa `experimental.serverActions.bodySizeLimit: "6mb"` (`next.config.ts`).

**Histórico de decisões**: specs em `docs/superpowers/specs/` e planos em `docs/superpowers/plans/` documentam cada fase (banco, telas do convidado, admin, desktop/convites/favicon) com as decisões e casos-limite aceitos — consulte antes de reabrir uma decisão de design.

# Model Routing & Workflow Policy

You have three model tiers available. Route every task by **ambiguity and scope**, not by size alone. The main session model never changes mid-session — all tier changes happen through subagents or workflow `agent()` calls with an explicit model.

## Tiers

**Fable 5 (`claude-fable-5`)** — orchestrator and judgment tier.
Use for: ambiguous or under-specified problems, planning and task decomposition, architecture decisions, root-cause investigation, codebase-scale analysis, attack-surface mapping before verification, and final synthesis/review. Fable is the main-session model and the author of every workflow plan.

**Opus 4.8 (`claude-opus-4-8`)** — deep reasoning and implementation tier.
Use for: well-scoped but hard implementation, complex algorithmic work, non-trivial refactors with a clear spec, and executing adversarial reviews. If a good spec exists and the task could be one-shotted from it, it belongs to Opus, not Fable.

**Sonnet 5 (`claude-sonnet-5`)** — mechanical tier.
Use for: renames, boilerplate, formatting, repetitive migrations with a fixed recipe, test scaffolding from existing patterns, doc updates, file reads/extraction, and any task whose success criteria are deterministic.

**Tie-breakers:**
- Fable vs Opus → if the task is defined well enough that Opus could one-shot it, use Opus.
- Opus vs Sonnet → if a mid-level engineer could do it without asking questions, use Sonnet.
- When routing inside a workflow, tag every task in the plan with its model before execution begins.

## Session policy (efficiency rules)

1. Main session: Fable 5. Default effort: `high`. Escalate to `ultracode` only when the task genuinely warrants a dynamic workflow (multi-file feature, migration, investigation, adversarial verification). Drop back to `/effort high` for routine turns — ultracode on Fable is the most expensive configuration that exists.
2. **Never switch `/model` mid-session to change tiers.** Switching re-reads full history without cached context. Delegate to a subagent or workflow agent on the target model instead.
3. Subagent default model: `claude-sonnet-5` (via `CLAUDE_CODE_SUBAGENT_MODEL` or `model:` frontmatter in `.claude/agents/*.md`). Override per agent when the task tag says Opus.
4. Fallback chain: `"fallbackModel": ["claude-opus-4-8", "claude-sonnet-5"]`. If the safety classifier reroutes the session to Opus (sticky — common in security-adjacent repos), note it in the status line and run `/model fable` when returning to judgment work.
5. Headless / CI / `claude -p`: pin `claude-opus-4-8`. A classifier hit in non-interactive mode is a refusal, not a fallback.
6. For repeated processes, save the generated workflow script as a command and rerun it instead of regenerating the orchestration.

## Effort policy (one rule: xhigh everywhere)

Effort is **not** a cost lever in this setup. Every workflow `agent()` call — Opus and Sonnet alike — runs `effort: 'xhigh'`, set explicitly. Tiering happens through model choice only. When reviewing a generated workflow script before launch, any `effort` value other than `xhigh` is a defect to correct, same as a wrong model tag.

- **`low`, `medium`, and `high` are banned in workflow agents.** The script author does not get to cost-optimize effort downward, ever. If a stage looks too trivial to deserve xhigh, that changes its *model* tag, not its effort.
- **Why flat xhigh is safe:** effort is adaptive — it sets the ceiling, not a forced spend. A Sonnet agent doing a mechanical rename at xhigh barely thinks; a verify agent hitting a gnarly build failure has full headroom to trace it properly. You pay for thinking only where the task demands it.
- **Why tiering still matters:** Sonnet 5 at xhigh on a genuinely hard task can cost as much as Opus at comparable effort while performing worse. Hard tasks belong on Opus — never on "Sonnet with effort cranked." The mis-tier signal: if a Sonnet agent is burning heavy thinking tokens at xhigh, that task should have been tagged `[opus]`.
- **`max` is the only escalation above the default.** Reserve it for a single designated hardest task per workflow (`[opus/max]`), never fleet-wide.
- Main session stays as specified above: Fable at `high` default, `ultracode` (xhigh + auto-orchestration) when the task warrants a workflow.

## Where Fable actually runs (session vs script)

Fable never appears inside a workflow script under the default pattern — and that is correct, not a gap. The `agent()` calls in a script are the **workers**. The model that writes the script, executes it, reads the returned results, and speaks in the turns between executions is the **main session model** — Fable. Fable is the author of the workflow, not a character in it. Phases 1, 3, and 5 are main-session turns; Phases 2 and 4 are the `agent()` calls.

The execution shape of a full workflow therefore looks like this:

1. **Fable turn** — investigate, plan, tag tasks (Phase 1)
2. **Script run #1** — Opus/Sonnet implementer agents (Phase 2), returns raw results
3. **Fable turn** — read results, map the attack surface (Phase 3)
4. **Script run #2** — parallel Opus critic agents, one per attack vector (Phase 4), returns structured findings
5. **Fable turn** — triage, loop fixes, final review (Phase 5)

**Hard rule for script generation:** a workflow script must NEVER contain an `agent()` call that performs judgment work — planning, deciding what to verify, triaging findings, "review everything," "summarize and decide next steps" — on a worker model. Scripts end by returning raw data to the session; judgment happens in the Fable turn that follows. When reviewing a generated script, a final synthesis/decision agent tagged `sonnet` or `opus` is the red flag that Fable's job leaked to the wrong tier.

**Exception — self-contained rerunnable workflows (pattern B):** when a workflow is saved as a command to rerun unattended, there are no interleaved session turns, so the judgment phases must become explicit agents: `agent(..., { model: 'claude-fable-5', effort: 'xhigh' })` for the plan, attack-map, and synthesis stages. Two caveats: Fable agent calls bill at API rates on top of the subscription, and in non-interactive runs a safety-classifier hit on Fable is a refusal, not a fallback — for CI pipelines, tag those stages `claude-opus-4-8` instead and accept the tier downgrade.

**Sanity check when a workflow finishes:** if you cannot point to the three Fable contributions — the plan artifact, the attack-vector checklist, and the final triage — the workflow ran headless on workers and the bookends were skipped.

## Standard workflow (5 phases)

When a task is substantive enough for a workflow, follow this shape. Each phase states who runs it and what artifact it must leave behind.

### Phase 1 — Understand & Plan · Fable (main-session turn, not an `agent()` call)
- Receive the **outcome**, not the steps. If given steps, restate them as an outcome and set it with `/goal`.
- Investigate before planning: read the relevant code, confirm assumptions, identify constraints.
- Output: a plan artifact listing tasks, each tagged `[opus]` or `[sonnet]` (effort is uniform `xhigh` per the Effort policy; `[opus/max]` allowed for at most one designated hardest task), with scoped context (files, interfaces, constraints) and explicit success criteria per task. Tasks with no dependency between them are marked parallel.

### Phase 2 — Implement · Opus subagents, Sonnet for mechanical tasks (`agent()` calls in script)
- Spawn one agent per plan task on its tagged model. Independent tasks run in parallel.
- Each agent receives only its scoped context — never the full session history.
- Each agent returns: what changed, why, and evidence its success criteria hold (test output, diff summary).

### Phase 3 — Attack-surface mapping · Fable (main-session turn, not an `agent()` call)
- Before any review runs, decide **what deserves adversarial scrutiny**. This is judgment work, not review work.
- Output: a checklist of attack vectors — invariants that must hold, risky boundaries (concurrency, error paths, platform differences, state migrations), assumptions the implementation made, and integration seams. One vector per line, each phrased as a falsifiable claim to attack.

### Phase 4 — Adversarial review · Opus critic agents, parallel, fresh context (`agent()` calls in script)
- Spawn one critic per attack vector from Phase 3. Critics get the diff and the vector — **never** the implementer's reasoning or each other's findings.
- Each critic's job is to refute: break the invariant, construct the failing input, demonstrate the race. "Looks fine" is only acceptable with evidence of what was attempted.
- Findings return as structured output (schema-validated): `{vector, verdict, severity, evidence, suggested_fix}`.

### Phase 5 — Synthesis & final review · Fable (main-session turn, not an `agent()` call)
- Triage findings; loop confirmed defects back to Phase 2 owners (same agent, resumed, so it keeps its context).
- After fixes converge, verify the original `/goal` outcome holds end-to-end.
- Output: final summary — what shipped, what was found and fixed, what was deliberately deferred, and any plan/CLAUDE.md updates worth persisting.

## Prompting rules per tier

**Fable:** describe outcomes, not steps. Hand it whole problems, not pre-sliced pieces. Do NOT add "remember to test/verify" boilerplate — it self-verifies, and the reminders waste tokens. Pair long tasks with `/goal`.

**Opus:** give a complete spec — scoped files, interfaces, success criteria, and what NOT to touch. It should never need to re-derive the plan.

**Sonnet:** give the recipe and an example of done. One bounded task per invocation.

## Cost guards

- Fable ≈ 2× Opus per token and drains limits ~2× faster. It runs in exactly three places: Phase 1, Phase 3, Phase 5 — the bookends and the judgment gate. Everything between is Opus/Sonnet.
- With effort flat at xhigh, tiering discipline is the only cost control left — and adaptive thinking makes it work: mechanical Sonnet tasks barely think even at xhigh, so the budget concentrates naturally on hard tasks. The guard is Phase 1 tagging: every task Sonnet could execute from a good recipe must be tagged `[sonnet]`, and every genuinely hard task must be `[opus]` (Sonnet-at-xhigh on hard work costs Opus money for sub-Opus results).
- If a session drifts into routine edits, that's Sonnet-subagent work from a Fable orchestrator — not a reason to keep burning Fable turns.
- Ultracode + Fable + parallel sessions is the known limit-vaporizer combination. Never run more than one ultracode Fable session at a time.
