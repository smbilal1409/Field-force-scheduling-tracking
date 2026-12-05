---
name: viva-guide
description: Write a viva study guide for a FieldForce module (or a member's set of modules) so a group mate can learn and defend it. Use when the user types /viva-guide Mxx or /viva-guide <member>.
argument-hint: "Mxx | member letter A–E"
disable-model-invocation: true
---

# Viva guide for $ARGUMENTS

Audience: a group mate who did not write the code and has two weeks to understand it well enough to answer the professor. The professor's rule: if a student cannot explain how their part works, why it is built this way, or what would break if a piece were removed, they get zero for it.

1. Find the modules: if `$ARGUMENTS` is a member letter, use the ownership table in `docs/IMPLEMENTATION_PLAN.md` §10. Read `docs/modules/Mxx-*.md` and **the actual code** of those modules (do not rely on the plan alone – describe what the code really does).
2. Write `docs/viva/<Mxx or member>-guide.md` with:
   1. **The 60-second pitch** – what the part does, as you'd say it in the demo.
   2. **Concepts to know first** – the underlying web concepts with a 3-line plain explanation each (e.g. JWT, middleware, Dapper parameters, transactions, optimistic concurrency, Angular signals, interceptors, service workers, IndexedDB, geolocation API, multipart upload).
   3. **Code walkthrough** – file by file in request order, with `path:line` references and the key 5–15 lines quoted and explained.
   4. **Why it is built this way** – each decision, the alternative, and why we did not pick it.
   5. **What breaks if…** – at least 6 "remove/change X → Y happens" items.
   6. **Likely viva questions** – 15+ questions with short model answers, from easy to hard, including "how would you change it to…".
   7. **Hands-on exercises** – 4–6 small changes to try (e.g. add a field, add a validation rule, add a new status check), each with the files to touch. Doing these and committing them from their own account is their best preparation.
   8. **Demo script** for this part (logins, clicks, what to say).
3. Plain English, short sentences, no filler.
