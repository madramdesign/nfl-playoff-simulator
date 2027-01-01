# Technology evaluation rules (reusable)

These rules hold for any project. They contain no facts or decisions about NFL Universe; those are in [../TECHNOLOGY_RESEARCH.md](../TECHNOLOGY_RESEARCH.md). To reuse them elsewhere, copy this file alone.

## 1. Before looking for a tool
1. Write the problem in one sentence, with a measurement of how bad it is now. No measurement, no search.
2. Check what the project already has. Extending it is always the first option.
3. Write what "solved" would look like as a number.

## 2. What to record for each candidate
1. What it is for.
2. Which problem it solves here.
3. How it improves the project.
4. Fit with the current stack.
5. Difficulty: small, medium or large.
6. Performance cost, measured where possible.
7. Security: new code, access, data leaving the system.
8. Licence, read from the licence file. Note mixed or changed licences.
9. Price: free limit, first paid step, and what triggers it.
10. Verdict: adopt, test or reject, with the reason and what would change it.

Also record the version, last release date, whether it is maintained, and the date checked.

## 3. Evidence
- Prefer the official documentation, licence file and package registry. Say when only a search extract was seen.
- Separate *read*, *measured* and *not verified*. Never fill a gap from memory.
- A vendor's benchmark is a claim. Repeat it on your own data or do not quote it.
- Name projects that are abandoned or not released for 12 months.

## 4. Deciding
- Prefer the smallest thing that solves the measured problem.
- Count the running cost: updates, credentials, backups and one more thing that can fail.
- Fashion, stars and "industry standard" are not reasons.
- A trial needs an end date, a success number and a way back.
- A public address is not permission. Read the terms for automated use, storage, redistribution and commercial use.
- Ideas may be reused; code only under its licence. Copyleft code (GPL, AGPL) needs a deliberate decision first.

## 5. Keeping the record
- Never delete a rejection. Record the reason and what would reopen it.
- Re-check a verdict when its trigger fires, the licence or price changes, or after 12 months.
- Keep each project's findings in that project. Only rules like these are shared.
