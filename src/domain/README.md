# domain

Display math and constants: goal progress, minutes still needed per day, formatting. No React, no
network, no database. Each module has a `*.test.ts` beside it. Pages call these; they do not
compute. Rules that guard data (event window, daily cap, who can write, totals and ranking others
see) live in the database instead (CLAUDE.md rule 6).
