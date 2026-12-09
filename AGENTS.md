# Presupuesto Felo — AGENTS.md

## 1. Project purpose

Presupuesto Felo is a personal multi-user budgeting application built with Next.js and Firebase/Firestore.

The application manages:

- income;
- real pay cycles;
- fixed financial commitments;
- variable expenses;
- credit cards;
- credit-card purchases;
- credit-card payments;
- spending categories;
- bank/expense account balance;
- committed money;
- real available cash;
- user authorization;
- push-payment reminders.

The application contains real financial data and financial calculations. Preserve accounting consistency and existing historical data.

Do not make assumptions about financial behavior when the current code or business rules can answer the question.

---

# 2. Core stack

Current architecture includes:

- Next.js
- React
- TypeScript
- Firebase Authentication
- Firestore
- Firebase Admin SDK where server-side privileged access is required
- Firestore Security Rules
- Vitest
- Firebase Emulator Suite for rules testing
- Vercel deployment

Before introducing a new dependency, first determine whether the existing project already provides the required capability.

Do not upgrade framework or package versions unless explicitly requested.

Inspect `package.json` before assuming exact dependency versions.

---

# 3. Working style

## Act directly

Before starting any new feature, bug fix, or substantial refactor, inspect Git status and create a dedicated Git branch with a descriptive name. Preserve existing user changes. If the intended branch already exists, inspect its state before switching or continuing. Do not implement directly on `main`. Creating a branch does not authorize committing, pushing, or publishing Firebase resources.

For normal development tasks:

- inspect the relevant files;
- understand the existing implementation;
- make the required changes;
- run the appropriate tests;
- run the build;
- report exactly what changed.

Do not repeatedly ask for approval before normal code edits, builds, linting, tests, or other non-destructive development operations.

Ask before:

- deleting important data;
- performing destructive migrations;
- resetting Firestore;
- deleting collections;
- rewriting Git history;
- removing large features;
- changing business rules when requirements are genuinely ambiguous.

Do not stop after describing a fix when the task clearly asks for implementation.

---

# 4. Before modifying code

Always inspect the current version of the relevant files before editing them.

This repository has evolved significantly and older implementations may still exist in Git history, copied files, prompts, or documentation.

The working tree is the source of truth.

Do not:

- reconstruct current code from memory;
- assume an older implementation is still present;
- overwrite newer behavior because an older file looks simpler;
- blindly replace complete modules without checking their current responsibilities.

When multiple systems interact, trace the full data path first.

Example:

`Firestore -> useBudgetData -> domain calculation -> dashboard/controller -> UI`

For financial bugs, identify which layer owns the calculation before modifying the UI.

---

# 5. Implementation philosophy

Prefer:

- explicit types;
- small domain functions;
- deterministic calculations;
- backwards compatibility;
- derived values instead of duplicated stored values;
- financial values rounded consistently to cents;
- clear separation between real cash movement and credit-card debt;
- existing helpers and domain abstractions.

Avoid:

- magic numbers;
- hardcoded user balances;
- duplicated financial calculations;
- putting business logic directly in React presentation components;
- silent data migrations;
- changing unrelated code while fixing a focused issue.

If a value such as `$2,387.00` is expected, never hardcode it.

The underlying transactions and formulas must derive the result.

---

# 6. Important domain files

Important files currently include or may include:

- `src/lib/budget/types.ts`
- `src/lib/budget/constants.ts`
- `src/lib/budget/utils.ts`
- `src/lib/budget/expense-account.ts`
- `src/lib/budget/credit-card-payment-calendar.ts`
- `src/hooks/useBudgetData.ts`
- `src/hooks/useBudgetDashboard.ts`
- `src/hooks/useCreditCardSummaries.ts`
- `src/hooks/useExpenseAccount.ts`
- `src/hooks/useCreditCards.ts`
- `src/components/budget/ExpenseAccountCard.tsx`
- `src/components/budget/CreditCardsView.tsx`
- fixed-payment components/modals
- movement/expense modals
- `firestore.rules`

Exact names and paths should be verified against the working tree.

---

# 7. Money calculations

Money calculations must be rounded to cents.

Use the project's existing money-rounding helper when available.

Do not rely on floating-point equality for determining whether financial obligations are complete.

Preserve existing tolerance logic such as `TOLERANCIA_MONEDA` where applicable.

Negative financial results can be meaningful.

For example, `disponibleReal` may legitimately be negative to show a deficit.

Do not automatically clamp financial deficits to zero unless the domain rule specifically requires it.

---

# 8. Expense account model

The expense account represents actual money held in the operating bank account.

The account has:

- a real starting/recalibrated balance;
- a starting balance date;
- deposits;
- bank/debit expenses;
- completed fixed payments that actually leave the bank;
- real credit-card payments.

Credit-card purchases do NOT immediately reduce the bank account.

They become credit-card debt.

The bank account is reduced only when an actual payment leaves the bank.

---

# 9. Expense account recalibration

A historical reconciliation was intentionally abandoned.

A real bank balance was used as a new financial baseline.

Historical transactions before that recalibration are retained for reference but must not be replayed into the new account balance.

The account model includes fields similar to:

- `saldoInicial`
- `fechaSaldoInicial`
- `ingresosIncluidosEnSaldoInicial`
- `gastosIncluidosEnSaldoInicial`
- `pagosFijosIncluidosEnSaldoInicial`
- `pagosTarjetaIncluidosEnSaldoInicial`

When working on account calculations, preserve the recalibration boundary.

Do not reintroduce old transactions into the current bank balance.

---

# 10. Expense account — real available money

The intended conceptual calculation is:

`totalComprometido = reservasFijas + tarjetasReservadas - solapamiento + ahorroApartado`

and:

`disponibleReal = saldoActual - totalComprometido`

Where:

- `saldoActual` is actual bank cash;
- `reservasFijas` represents outstanding fixed obligations that must be funded;
- `tarjetasReservadas` represents credit-card payments currently requiring bank money;
- `solapamiento` removes double counting.
- `ahorroApartado` sums the allocated amounts of active savings goals in the operating account, not their unfunded targets.

Savings allocations and releases change reserved money only. They must never create bank deposits, withdrawals, card payments, or ledger entries. Completed goals remain reserved until explicitly released. Archived goals must have zero allocated money and remain immutable. Preserve allocations during bank recalibration and show deficits rather than silently reducing savings. If savings cannot be loaded reliably, do not display a spendable balance that assumes they are zero.

Never use current total credit-card debt blindly as immediate committed bank cash.

Only the amount that the credit-card payment logic says currently requires reservation should be included.

---

# 11. Fixed commitments

A `CompromisoFijo` includes information such as:

- amount;
- due day;
- budget quincena;
- payment priority;
- preferred payment method;
- optional credit-card ID;
- active state.

Important:

`quincenaPresupuestaria` must be respected.

Do not reserve all active commitments for the entire month simultaneously.

A previous bug caused Q1 and Q2 commitments to be reserved together.

The fixed-reservation calculation must filter by the relevant financial/budget quincena.

Current behavior intentionally keeps the FULL fixed commitment reserved until that commitment is completed.

Example:

Fixed commitment: `$145`

Registered partial payment: `$50`

The fixed reservation remains:

`$145`

not:

`$95`

This is intentional.

---

# 12. Fixed payments made by credit card

A fixed obligation can be paid using a credit card.

When that happens:

- the fixed payment must reference the corresponding `tarjetaId`;
- the card debt must increase;
- no bank expense should be generated at purchase time;
- the fixed commitment and card balance must not be double counted.

A completed fixed commitment paid entirely by card behaves as:

- fixed reservation = `$0`;
- card debt remains;
- overlap = `$0`.

For a partially paid fixed commitment:

Example:

- fixed commitment = `$145`
- `$50` charged to a card
- fixed reservation remains `$145`
- card payment obligation may also contain that `$50`

The overlap mechanism exists to prevent double counting.

Conceptually:

`$145 + $50 - $50 = $145`

Overlap must be computed per credit card, not globally.

---

# 13. Credit-card model

Credit-card balances are separate from bank cash.

Current cards may include cards such as:

- Apple
- Costco
- Walmart

Do not hardcode these names into business logic.

Cards are configurable entities.

Typical card information includes:

- starting balance;
- starting date;
- cutoff day;
- payment day;
- active state;
- payment strategy;
- optional payment target;
- optional credit limit.

Payment strategies include concepts such as:

- pay full balance;
- target payment;
- minimum payment.

Use the current type definitions as the source of truth.

---

# 14. Credit-card payment windows

The application has payment-window logic.

The intended strategy is generally to prepare payment approximately five days before the cutoff.

The card system distinguishes between:

- current balance;
- principal obligation;
- whether the principal cutoff obligation has been covered;
- purchases after principal coverage;
- additional balance before cutoff;
- whether payment action is currently required.

Do not replace this system with a simplistic:

`reserve entire credit-card balance`

calculation.

The account should use the card summary's bank-reservation value, currently represented by a concept such as:

`montoReservarCuenta`

Only the amount currently requiring bank funding belongs in `tarjetasReservadas`.

---

# 15. Current known card behavior

A card outside its payment window may have debt without immediately reducing `Disponible real`.

Example:

A card can have a `$557` balance while its cutoff is still sufficiently far away.

That full `$557` should not automatically become an immediate bank reservation simply because it exists.

When the card enters the payment window, the existing payment-calendar logic determines what requires action.

---

# 16. Credit-card pending transactions — verified baseline

TASK-001 inspected commit `6dab6c7618cd1f7013985e8aafddc2cce11608bc`. The verified inventory, open findings and priorities are in [ROADMAP.md](ROADMAP.md); recorded implementation milestones are in [CHANGELOG.md](CHANGELOG.md).

Pending transaction types, normalization, persistence, state selection, history badges and state editing already exist. Official card summaries separate posted and pending amounts. Do not rebuild those features.

TASK-003 corrected pending purchase reservations: `src/lib/budget/credit-cards/summary.ts` excludes pending purchases from `montoReservarCuenta`, and `transaction-state.ts` defines posted compatibility for summaries and official purchase timelines. Pending purchases remain available for explicitly projected amounts. TASK-004 corrected external pending payment reservations (F-02); TASK-005 aligns push input with posted transactions and fixed card charges (F-03). TASK-008 exposes pending/projected UI metrics; TASK-010 adds one-click confirmation. Consult TASKS for validation/publication. Do not treat them as approved changes to the business rules.

Required behavior:

Allow the user to register transactions that are still shown as pending by the card issuer.

A pending card transaction must be stored and visible, but it must NOT yet affect official card accounting totals.

Use a state similar to:

`EstadoTransaccionTarjeta = "pendiente" | "contabilizada"`

For non-credit-card expenses the card state should normally be `null`.

---

# 17. Pending transaction semantics

A credit-card transaction with:

`estadoTarjeta = "pendiente"`

must:

- remain stored in Firestore;
- appear in transaction history;
- display clearly as pending;
- contribute to a separate pending amount;
- contribute to an optional projected balance;
- remain editable/deletable as appropriate.

It must NOT affect:

- official card balance;
- official aggregate card balance;
- official posted purchases total;
- cutoff calculations;
- principal payment calculations;
- additional payment calculations;
- `Pagar ahora`;
- account `tarjetasReservadas`;
- account `Disponible real`.

When changed to:

`estadoTarjeta = "contabilizada"`

it begins participating normally in all card calculations.

---

# 18. Backwards compatibility for pending transactions

Historical expense documents do not contain `estadoTarjeta`.

Those historical credit-card transactions MUST be interpreted as:

`"contabilizada"`

This avoids changing all historical balances.

Do not require a Firestore migration merely to support this feature unless there is a separate reason to perform one.

The normalization layer should provide compatibility.

---

# 19. Pending transactions — existing implementation and remaining work

- Domain/persistence: `EstadoTransaccionTarjeta`, expense/payment models, legacy normalization and explicit rules already exist.
- Calculations: `useCreditCardSummaries.ts` delegates to `src/lib/budget/credit-cards/`; `summary.ts` separates posted/pending transactions and exposes `comprasPendientes`, `pagosPendientes` and `saldoProyectado`. Pending purchases do not reserve bank cash. Existing pending payment reservation semantics remain separate; TASK-004 excludes external pending payments from bank reservations.
- UI: `VariableMovementForm.tsx` selects the state (default `contabilizada`), and `VariableMovementsSection.tsx` shows badges. TASK-008 exposes per-card and aggregate pending/projected metrics in `CreditCardsView.tsx`.
- Confirmation: editing an existing movement changes its state through `useBudgetData.actualizarMovimiento`, using the audited update helper without deleting/recreating the document. TASK-010 adds a Contabilizar action through `useBudgetData.confirmarMovimiento` and the existing audited transaction helpers, reading current data and preserving bank settlement independently; legacy bank inference is preserved using existing fields. It never deletes/recreates the source or overwrites other fields from a stale list row.

Keep state changes atomic with their history entry and preserve the original creation timestamp. Real-time listeners must update dependent calculations. Fixed payments are immediately posted and have no pending state. See [ROADMAP.md](ROADMAP.md) for the next scoped tasks; request Git upload approval after each completed and validated task.

---

# 20. Expense categories

Credit-card expense categories are configurable.

The application currently supports budget-linked categories such as:

- food/supermarket;
- gas;

and categories such as:

- Other

which may not consume a variable-budget category.

Do not assume every card purchase maps to `CategoriaVariable`.

`categoria` may legitimately be `null`.

The transaction may additionally contain fields such as:

- `categoriaTarjetaId`
- `categoriaTarjetaNombre`
- `comentario`

Preserve this design.

Do not revert it to a simple hardcoded category enum.

---

# 21. "Other" category

The configurable `Otro` category may require a comment.

It may create card debt without consuming the Food or Gas budget.

Preserve this behavior.

Do not automatically assign `Otro` purchases to Food or Gas.

---

# 22. Firestore rules

Financial writes from the application must preserve the atomic change history in `users/{uid}/historialCambios`. Use the audited write helpers in `src/lib/history/client-writes.ts`; for existing transactions, record the event in the same transaction. Server-side deletion, restoration and bank recalibration use `src/lib/history/server.ts`. Never replace these flows with a financial write followed by a best-effort history write. Keep history append-only and preserve the original record creation timestamp. Do not fabricate past events or claim that external scripts, direct console writes or older clients are covered.

Any new persisted field must be reviewed against `firestore.rules`.

This project intentionally uses explicit schemas with constructs such as:

- `keys().hasOnly(...)`
- `keys().hasAll(...)`

When adding a persisted field:

1. update the TypeScript model;
2. update read normalization;
3. update write logic;
4. update Firestore validation;
5. update rules tests if applicable.

Never weaken security rules simply to make an application write succeed.

Do not use broad allow rules as a shortcut.

Card IDs and other user-scoped references must continue to belong to the same authenticated user's namespace.

## Firebase publication after completed changes

After every completed change, check whether it requires publishing Firebase resources, including Firestore rules, indexes, or other Firebase configuration.

If Firebase publication is required:

1. finish the implementation and relevant validation, including emulator tests for changed Firestore rules;
2. describe the exact resources to publish, the target Firebase project, and any pending Firebase changes from earlier tasks;
3. ask once: `Los cambios están validados. ¿Quieres que publique [recursos] en Firebase, en el proyecto [proyecto]?`;
4. wait for explicit user approval before deploying, unless the user already authorized that exact deployment in the current task;
5. after approval, use the existing deployment script and limit deployment to the approved resources;
6. verify the command result and report what was published, or the actual error if publication failed.

Committing or pushing to Git does not authorize Firebase publication. Never treat silence as approval. If the user declines, leave the validated changes ready and report that publication remains pending.

If the change does not require publishing Firebase resources, do not request a Firebase deployment.

For Firestore rules, use `npm run deploy:rules -- --project <verified-project-id>` after approval. Verify the target project from the current configuration; do not assume that a remembered project or a CLI default is correct. Do not deploy all Firebase resources when only rules were approved.

---

# 23. Multi-user architecture

Budget data is user-scoped.

Use the existing helpers for user paths, such as:

- `getUserCollection(...)`
- `getUserDocument(...)`
- `getUserConfigDocument(...)`

Do not revert user-scoped collections back to global Firestore collections.

Authorization is enforced through authenticated/authorized users and user-specific data paths.

Preserve this architecture.

---

# 24. Access requests

The application includes an access-request flow.

A new user can request access.

An administrator can approve or deny the request.

Do not bypass this flow when modifying authentication or Firestore rules.

---

# 25. New-user behavior

New users should begin with clean financial values.

Do not copy another user's balances, flows, transactions, or card values.

Default financial state should be zero/empty unless configuration explicitly provides another default.

---

# 26. Carry-over behavior

The budget includes quincenal/cycle carry-over behavior.

Surplus from one budget period can move to the following period according to the existing budget logic.

Do not redesign carry-over while working on unrelated card/account features.

---

# 27. Payment reminders

The application includes credit-card reminder/push logic.

The intended reminder concept is approximately five days before cutoff/payment action according to the existing payment-calendar implementation.

When transaction state changes affect card balances, ensure pending transactions do not accidentally generate payment alerts.

Do not alter notification behavior unless required by the feature being implemented.

---

# 28. UI conventions

Preserve the existing visual system unless explicitly asked to redesign it.

Prefer extending current components rather than creating unrelated duplicate components.

Financial values should clearly distinguish:

- actual;
- pending;
- projected;
- reserved;
- paid;
- available.

Do not present projected values as official balances.

For pending card transactions, visual wording should be explicit.

Good:

`Pendiente $74.40`

`Saldo proyectado $112.45`

Avoid ambiguous labels such as:

`Total $112.45`

when part of that number is not yet posted.

---

# 29. React/Next.js practices

Follow the current project architecture.

Do not move business calculations into JSX merely because the UI needs a new value.

Use:

- domain helpers;
- hooks;
- memoized derived state where appropriate;
- existing components.

Avoid unnecessary state when a value can be derived.

Do not introduce server/client boundary changes without understanding the current component structure.

---

# 30. TypeScript practices

Avoid `any`.

Prefer:

- discriminated unions;
- explicit domain types;
- nullable types when null has domain meaning;
- exhaustive handling where practical.

Do not hide type errors with unsafe assertions.

If TypeScript exposes a mismatch, fix the underlying data model or transformation.

---

# 31. Legacy data

Firestore contains historical documents created under older versions of the application.

Normalization code is important.

When adding new fields:

- determine the correct fallback for historical documents;
- avoid breaking reads;
- avoid forcing unnecessary mass migrations;
- document the fallback behavior.

Example:

Missing `estadoTarjeta` on an old credit-card transaction means:

`contabilizada`

not:

`pendiente`.

---

# 32. Testing

After a focused implementation, run the narrowest relevant tests first.

Then run the full appropriate validation.

At minimum for significant TypeScript changes:

`npm run build`

When Firestore rules change, also run the project's Firestore rules tests/emulator tests where available.

After they pass, follow the Firebase publication and approval workflow in section 22 before deploying.

Do not claim success if a build or test failed.

Report the exact failing file and error.

---

# 33. Build failures

When a build fails:

1. stop adding unrelated features;
2. fix the current build error;
3. rerun the build;
4. only then continue.

Do not stack additional changes on top of a known TypeScript failure.

---

# 34. Regression protection

Before changing a financial formula, identify the expected invariants.

Examples:

A credit-card purchase:

- increases card debt when contabilized;
- does not directly reduce bank cash.

A card payment has independent issuer and bank states:

- reduces official card debt only when `estadoTarjeta` is posted;
- reduces operating cash only when its own-account `estadoBanco` is completed;
- reserves pending operating withdrawals without duplicating debt funding or already debited money.

A pending card purchase:

- is visible;
- does not yet increase official card debt;
- does not alter the bank account.

A fixed commitment paid with card:

- must not reduce the bank at purchase time;
- must increase card debt when contabilized;
- must not be counted twice through both fixed reservation and card reservation.

---

# 35. Do not hardcode current personal values

Current balances and transaction amounts are runtime data.

Never encode values such as:

- current bank balance;
- current card balance;
- current available money;
- expected available money;

inside source code merely to make the UI match a screenshot.

Screenshots and current balances are diagnostic evidence, not configuration.

---

# 36. Current expense-account status

The previous bug that reserved every active fixed commitment in the month was identified.

Fixed reservations must respect the relevant budget quincena.

Do not revert that correction.

The card reservation should continue to come from the card payment-window calculation rather than the entire card balance.

---

# 37. Preserve diagnostics while stabilizing financial logic

The expense-account UI currently contains or may contain a useful committed-money breakdown:

- Reservas fijas
- Tarjetas reservadas
- Solapamiento
- Total comprometido

Keep this breakdown while financial logic is being stabilized unless explicitly asked to remove it.

It is useful for diagnosing discrepancies.

---

# 38. Git workflow after every completed change

After EVERY completed development change, feature, fix, or implementation step:

1. finish the implementation;
2. run the relevant tests;
3. run the required build or validation;
4. confirm that the change is complete;
5. inspect `git status`;
6. summarize what changed;
7. ask exactly once for commit/push approval only if that exact scope is not already explicitly authorized; otherwise execute the approved publication automatically, including its completion record.

Use wording similar to:

`The change is complete and validated. Do you want me to commit and push it to Git?`

Do NOT commit or push before receiving an explicit yes from the user.

If the user answers yes:

- inspect the current diff;
- include only the files related to the completed work unless the user explicitly wants all current changes;
- create an appropriate commit message based on the completed task;
- run `git add`, `git commit`, and `git push` automatically;
- do not ask for separate approval for each Git command;
- report the resulting commit and push status.

Prefer a single chained command when appropriate:

`git add <files> && git commit -m "<message>" && git push`

If all current changes belong to the completed task and are safe to include, this may be:

`git add . && git commit -m "<message>" && git push`

However, do not blindly use `git add .` if unrelated changes exist.

Always inspect `git status` and preferably `git diff` first.

If the user answers no:

- do not commit;
- do not push;
- leave the working tree unchanged;
- continue with the next requested task when appropriate.

In continuous development mode, a declined Git publication pauses the sequence with the validated changes preserved. Do not begin another backlog task or mix its changes into the unpublished work.

Do not repeatedly ask about Git while a task is still in progress.

Ask only after the change is fully implemented and validated.

If validation fails:

- do not offer to push yet;
- fix the failure first;
- rerun validation;
- only offer the Git upload after the change passes.

If `git push` fails because of authentication, remote configuration, conflicts, branch protection, or another Git issue:

- report the exact error;
- attempt safe non-destructive remediation when appropriate;
- never force-push unless explicitly requested.

Never:

- rewrite Git history without explicit instruction;
- force-push without explicit instruction;
- discard unrelated user changes;
- commit secrets or `.env` files;
- commit generated credentials or service-account files.

---

# 39. Commit message conventions

Commit messages should be concise and describe the completed behavior.

Prefer messages such as:

`feat: add pending credit card transaction state`

`feat: exclude pending card transactions from balances`

`fix: reserve fixed commitments by budget quincena`

`fix: avoid duplicate card and fixed-payment reservations`

`test: add pending card transaction coverage`

Do not use vague messages such as:

`changes`

`update`

`fix stuff`

When a completed step belongs to the numbered implementation plan, the commit may reflect that step.

Example:

`feat: complete 2B.3A pending card persistence`

---

# 40. Scope discipline

When fixing an issue, do not opportunistically refactor unrelated modules.

If you notice another issue:

- mention it separately;
- do not include it in the current patch unless it blocks the requested work.

This is especially important in financial-domain code because unrelated refactors make regressions difficult to diagnose.

---

# 41. Comments and documentation

Comments should explain domain reasoning, not restate obvious syntax.

Useful:

`Pending card transactions are excluded because the issuer has not posted them yet.`

Not useful:

`Increment total by amount.`

Preserve important historical/business-rule comments when modifying existing functions.

---

# 42. When requirements conflict with current code

Do not silently choose one.

First determine whether:

- the implementation is wrong;
- the business rule changed;
- historical compatibility explains the difference.

For clear bugs, fix them.

For genuine business-rule ambiguity with material financial impact, explain the conflict before changing behavior.

---

# 43. Plans for complex work

For multi-file features or significant financial refactors, create a short implementation plan before editing.

The plan should identify:

- affected files;
- data-model changes;
- calculation changes;
- migration/backwards-compatibility requirements;
- Firestore-rule changes;
- UI changes;
- tests.

Then implement the plan rather than stopping after planning.

For small isolated fixes, proceed directly.

---

# 44. Definition of done

A task is not finished merely because code was edited.

For relevant tasks, completion means:

- current code inspected;
- requested behavior implemented;
- TypeScript compiles;
- applicable tests pass;
- Firestore rules updated if persistence changed;
- backwards compatibility considered;
- no unrelated financial behavior was changed;
- results and remaining limitations are clearly reported.

After all applicable validation passes, the final step before moving on is:

**Resolve Git publication: ask once if approval is missing; if explicitly authorized, automatically commit/push and verify the same-task completion record without another approval.**

Do not consider the Git upload itself mandatory for task completion.

The user decides whether the completed change should be uploaded.

---

# 45. Current roadmap and baseline

Use [TASKS.md](TASKS.md) as the authoritative operational task registry and [ROADMAP.md](ROADMAP.md) for strategic findings and priorities. Inspect the current tree before choosing a task; the baseline is not proof of deployed behavior. Do not infer a task's Git or Firebase status from a milestone or a resolved finding alone.

Savings goals, cash-flow projections, bank reconciliation, movement editing, persistent trash/restoration, CSV export and atomic change history already have implementations and tests. Do not recreate them as new features.

TASK-001 identified open issues in pending bank reservations, external pending payment reservations, push parity, fixed-payment reference validation, audit enforcement boundaries and full TypeScript validation. No production fixes were authorized by that documentation audit.

Create a dedicated branch before new implementation work, based on the latest validated implementation and including all completed dependencies. Preserve backwards compatibility and the financial rules above. After EACH validated task, resolve Git approval once (reuse explicit approval for that exact scope and its completion record); verify publication and closure before continuing, and only while continuous mode is active. Firebase publication requires its separate approval under section 22.

## Mandatory persistent task management

For every development session:

1. Consult AGENTS and [TASKS.md](TASKS.md) for the current instructions, summary, task record and evidence. Reuse verified context when unchanged; read only relevant sections/files in ROADMAP, README, CHANGELOG and the implementation. Recheck changed or uncertain evidence instead of rereading the entire repository.
2. Inspect the current Git status, branch, latest commit and relevant upstream evidence. Preserve unrelated and previously validated local changes.
3. Identify unfinished work and pending Git/Firebase publication. A `VALIDATED` task awaiting approval must not be reported as `COMPLETED` or silently abandoned.
4. Verify dependencies. Normally they must be `COMPLETED`; an explicit user instruction can authorize a scoped task on a preserved `VALIDATED` dependency, with the exception recorded. A `READY` label alone does not satisfy dependencies.
5. Create a dedicated branch before implementing a new task, including documentation tasks when safe. If local work must accompany the branch, record its origin and ownership; do not mix unrelated files into a commit.
6. Set the current task to `IN_PROGRESS` when implementation begins. Use only the statuses defined in TASKS; record a concrete blocker or failed command when applicable.
7. After implementation and required validation, update the task record and the summary. Use `VALIDATED` only when the acceptance criteria and checks are satisfied; use `COMPLETED` only after successful commit and push.
8. Record exact validation commands/results, scope, remaining limitations and verified dates. Do not fabricate historical evidence, deployment results or passing checks. If required validation fails, use `VALIDATION_FAILED` and resolve/report it before claiming validation.
9. Require explicit permission for the publication scope under section 38; once granted, automate add/commit/push and the same-task completion record without redundant approval. Another task needs its own authorization. Inspect the diff and include only the approved scope.
10. Track Firebase independently with its task publication status and follow section 22: finish and validate first, verify resources/project, ask once and wait for explicit approval. Git publication is not Firebase authorization.
11. Record the actual implementation hash, verified remote publication and COMPLETED status. User approval of a validated implementation also authorizes its completion-record commit/push, limited to that same task. Verify both publications; Firebase and merge to main remain independent.
12. Identify the next eligible task from TASKS and verify its dependencies. In continuous mode, use ROADMAP, AGENTS, current repository evidence and existing business rules to specify a `PLANNED` task's technical requirements, scope, regression tests, acceptance criteria and validation. Mark it `READY` only when sufficiently defined; never invent material financial/business decisions.
13. Follow the continuous development policy below. Only when continuous mode remains active, publication decisions are resolved and the working tree is ready, automatically start the next eligible task without requesting a separate implementation prompt. Keep tasks sequential; never implement several tasks in one patch or bypass per-task validation/publication approvals.

### Continuous development mode — controlled by the user

The user has authorized sequential backlog implementation, including technical specification of PLANNED tasks from existing requirements. This persistent authorization remains active across sessions until the user pauses, revokes or changes it. It authorizes implementation, not Git/Firebase publication, merges to main, production deployment, history rewriting or production-data changes.

For each task: select it and verify dependencies; derive and record missing technical details from evidence; set `READY`; create a dedicated branch from the latest validated implementation containing completed dependencies; set `IN_PROGRESS`; inspect and implement the smallest correct change; use focused tests while implementing, then complete all required validation before VALIDATED (full TypeScript, unit/emulator suites when applicable, ESLint, build and diff); reuse unchanged verified results under section 47 and repeat affected checks when necessary; resolve introduced failures; update TASKS, ROADMAP, CHANGELOG and other relevant docs; set `VALIDATED`; report concisely in Spanish and request only missing commit/push approval; execute an existing exact authorization without asking again.

When Git publication is authorized, commit/push only the approved task, verify its remote hash, update TASKS to COMPLETED and publish the completion-record follow-up under the same authorization, limited to that task. Do not recursively record the follow-up commit itself. Continue when publication decisions are resolved and the working tree is ready.

Firebase approval is independent and follows section 22. Resolve required Firebase publication decisions before starting another task; never treat Git approval, continuous mode or silence as deployment approval. Once decisions and approved record publication are resolved and the working tree is ready, automatically proceed with the next task. If Git publication is declined, preserve the changes and pause rather than proceeding on unpublished dependencies.

Pause only for:

- required Git implementation publication approval (its same-task completion-record follow-up is included);
- required independent Firebase publication approval;
- a material financial/business decision that cannot be determined from existing requirements and evidence;
- a technical blocker that cannot be resolved safely;
- completion of all eligible tasks;
- an explicit user request to pause.

Do not request separate permission to start each subsequent task or merely to specify technical details that can be determined from the repository. For a genuine unresolved business decision, document the evidence, decision needed and affected scope before asking. Preserve atomic financial history, user isolation, legacy compatibility and all financial invariants throughout.

The user can start a session with:

> Read AGENTS.md and TASKS.md. Continue with the current task, or identify and implement the next READY task.

If the current work is validated but waiting for publication approval, report that state and request the needed authorization before starting another task. Otherwise, with continuous mode enabled, specify the next PLANNED candidate from evidence and proceed when it becomes READY; pause for a missing material business decision, not merely for a missing task-specific prompt. The initial continuous-mode setup must publish TASK-MGMT-001 and resolve its completion-record publication before starting TASK-004.

Documentation responsibilities:

- `AGENTS.md`: permanent development instructions and financial invariants.
- `README.md`: application documentation.
- `ROADMAP.md`: strategic direction, risks, findings and priorities; resolving a finding does not prove a commit/push/deploy.
- `CHANGELOG.md`: verified implementation milestones and historical evidence, not live operational statuses.
- `TASKS.md`: authoritative operational status, dependencies, current task, validations, hashes and separate publication tracking. Update its summary and records together; link to it from other documents instead of duplicating live task statuses.

---

# 46. Final instruction

Treat this application as a financial system.

Prefer correctness, traceability, and predictable behavior over cleverness.

Inspect first.

Change the smallest correct layer.

Test the result.

Preserve existing business rules unless the task explicitly changes them.

After each validated change, ask once for missing Git approval or execute the exact publication already authorized, including its same-task completion record.

## Git completion-record policy — current user authorization

La política anterior de aprobación separada del registro queda sustituida por instrucción explícita del usuario: cuando autorice commit y push de una implementación validada, esa autorización incluirá su commit documental de finalización, limitado al registro de la misma tarea. Verificar primero el push de implementación, registrar el hash real y publicar ese seguimiento sin otra pregunta; no incluir cambios independientes ni generar cadenas de autorreferencia. Firebase y merge a main mantienen autorizaciones completamente independientes. No se autoriza publicar una implementación antes de la aprobación Git correspondiente.

## Independent card-payment and bank-settlement states — TASK-011

`PagoTarjeta.estadoTarjeta` governs official debt, cutoff coverage and push. `estadoBanco` (`pendiente` / `completado`) independently governs the withdrawal; `fechaLiquidacionBanco` is null while pending and a calendar date when completed. Use `card-payment-settlement.ts` for compatibility and bank predicates. Historical documents without bank fields infer pending from pending issuer state, otherwise completed, using `fecha` for bank settlement. Do not migrate historical records or couple explicit states again.

Own-account pending withdrawals remain reserved even after issuer posting. Funds sent but not yet posted reduce additional bank funding required, whether withdrawn or pending; never subtract such payments from official debt early. Preserve payment-window calculation and compute reservation as pending operating withdrawals plus the nonnegative remaining funding of the currently exigible debt. External payments never reserve/withdraw operating cash. Bank snapshots include only completed withdrawals by bank date, preserve previously included IDs, and later withdrawals use their bank date across recalibration. Editing either state preserves the same payment ID, original creation and atomic history. Both states must remain visible in payment form/history. Firebase changes for this implementation require fresh approval separate from TASK-006's completed deployment.

## Mandatory financial audit contract — TASK-007

All application financial creates/edits must atomically write the source, a fresh v1 immutable history event and its pointer at `users/{uid}/auditoriaFinanciera/{collection}/documentos/{id}`. Reuse history helpers, including categories and server-side repairs. Custom client transactions must call `registrarCambioEnTransaccion` in that same transaction; preserve original creation before queuing the source. Admin application mutations use `escribirCambioFinancieroServidor`; rules do not constrain privileged credentials. No best-effort audit or direct-write fallback. Timestamp-only touches are omitted before queuing any source write, not written without an event.

Canonical `firestore.rules` enforces the contract and denies client financial deletes; use the existing audited server trash/restoration flows. Legacy documents remain readable and adopt the contract on edit, without migration or invented events. Do not couple card posting and bank settlement. Bound audited groups to at most three categories or two records with external references; read all originals before writes. Reject operations beyond the budget without partial changes.

`firestore.transition.rules` is a temporary rollout artifact, identical except for the enforcement gate. Run `npm run audit:rules:check` whenever rules change; test both transition/legacy and definitive adversarial suites. Never silently publish transition or final rules. Follow [docs/AUDIT-ROLLOUT.md](docs/AUDIT-ROLLOUT.md), with independent approvals for each Firebase phase, main integration and Vercel. Require a named owner/deadline before opening a transition window, and close it explicitly. Final activation requires verified compatible production and client-update evidence; version markers alone do not prove all financial flows.

Track implementation validation, Git publication, production client update and enforcement activation separately in TASKS. Per the user's explicit TASK-007 instruction, TASK-PUB-007 owns the future integration/deployment/activation dependency and does not block TASK-008 once TASK-007's implementation is completed in Git. This exception permits subsequent development, never an unapproved deployment or indefinite unaudited production exception. No main merge, Vercel/Firebase publication or production-data writes are authorized by continuous mode.

# 47. Efficient development and publication — permanent workflow

- Explicit Git authorization covers automated add/commit/push and the same-task completion record. Verify remote hashes; do not ask again for an already approved scope or for individual Git commands. It does not authorize another implementation.
- Inspect only files relevant to the current task. Reuse verified repository/documentation context; check Git and changed evidence before relying on it. Avoid repeated full reads and unrelated exploration.
- Run focused tests during implementation. Before marking an implementation VALIDATED, finish all required checks and preserve their commands/results and relevant baseline in TASKS.
- Do not repeat expensive suites when the validated code, configuration, dependencies and relevant environment remain unchanged. Record why previous evidence still applies. Repeat affected checks after changes, failures, uncertain/stale evidence or environment differences; broaden only as needed to meet required validation. Documentation-only edits need document/link/status/diff checks unless they affect executable behavior or invalidate other evidence.
- Keep reports concise. Store permanent rules here, operational status/validation/publication in TASKS, strategic priorities in ROADMAP and brief milestones in CHANGELOG; link instead of duplicating implementation detail.
- Never reduce security, financial integrity, or required test coverage to save resources. No skipped regressions, weakened assertions, relaxed schemas or hidden failures for efficiency.
- Distinguish local validation, Git publication, hosted CI and production verification. Never claim hosted CI passed without checking the relevant SHA/run. Make a bounded status query at a useful point; do not repeatedly poll Actions. If unavailable or running, record that snapshot and a resume check.
- Firebase (including transition/final audit rules), Vercel, production deployments and merge to main retain independent explicit approvals. Follow docs/AUDIT-ROLLOUT.md and preserve TASK-PUB-007's rollout requirements.
- An explicit pause overrides automatic continuation. Finish only publications/work the user authorized before that pause; leave a clean tree and exact resume point in TASKS. Do not start the next task while paused.
