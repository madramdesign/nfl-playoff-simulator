# Who has clinched or is out, tiebreakers included: nflseedR's nfl_clinching_status() (MIT, Sebastian Carl and Lee Sharpe,
# https://nflseedr.com), run unchanged on the games file the build reads. Run by .github/workflows/clinch.yml.
#
# Usage: Rscript scripts/clinch.R <games.csv> <season> <out.json>
#
# The file keeps every result it was worked out from, so scripts/build.py can refuse it when one of them has since changed.
# Later results can never undo a clinch, so an older file is still right, only incomplete.
a <- commandArgs(TRUE)
g <- data.table::fread(a[1], na.strings = c("", "NA"))
season_ <- as.integer(a[2])
g <- as.data.frame(g[g$season == season_ & g$game_type == "REG", ])
if (nrow(g) != 272) stop("expected 272 regular-season games, found ", nrow(g))
g$result <- as.integer(g$home_score) - as.integer(g$away_score)
args <- list(games = g[, c("season", "game_type", "week", "away_team", "home_team", "result")], verbosity = "NONE")
if ("search" %in% names(formals(nflseedR::nfl_clinching_status))) args$search <- TRUE
s <- as.data.frame(do.call(nflseedR::nfl_clinching_status, args))
ok <- c("clinched", "alive", "eliminated", "undecided")
if (nrow(s) != 32 || !all(unlist(s[c("playoffs_status", "div_status", "seed1_status")]) %in% ok)) stop("unexpected answer from nflseedR")
s <- s[order(s$team), ]
done <- g[!is.na(g$result), ]
done <- done[order(done$game_id), ]
teams <- sprintf('  "%s": {"playoffs": "%s", "division": "%s", "top": "%s"}', s$team, s$playoffs_status, s$div_status, s$seed1_status)
games <- sprintf('  "%s": %d', done$game_id, done$result)
writeLines(c("{", sprintf(' "source": "nflseedR %s",', utils::packageVersion("nflseedR")), sprintf(' "season": %d,', season_),
  ' "teams": {', paste(teams, collapse = ",\n"), " },", ' "results": {', paste(games, collapse = ",\n"), " }", "}"), a[3])
cat(sprintf("%d results; playoffs: %s\n", nrow(done), paste(names(table(s$playoffs_status)), table(s$playoffs_status), collapse = ", ")))
