# What settles it this week (F03, DEC-075): which results of the week's open games make a team clinch, or put it out of, a
# playoff spot, its division or the No. 1 seed. Every combination of up to three results (wins, losses and ties) and of four
# (wins and losses) is put into the season and proved with nflseedR's nfl_clinching_status() (MIT), so each line holds
# whatever happens in every other game. Longer combinations are not looked for. Run by .github/workflows/rebuild.yml.
#
# Usage: Rscript scripts/scenarios.R <games.csv> <season> <out.json> [week: results from this week on are ignored, for checks on past seasons]
a <- commandArgs(TRUE)
season_ <- as.integer(a[2])
g <- as.data.frame(data.table::fread(a[1], na.strings = c("", "NA")))
g <- g[g$season == season_ & g$game_type == "REG", ]
if (length(a) < 4 && nrow(g) != 272) stop("expected 272 regular-season games, found ", nrow(g))
g$result <- as.integer(g$home_score) - as.integer(g$away_score)
if (length(a) > 3) g$result[g$week >= as.integer(a[4])] <- NA
GOALS <- c(playoffs = "playoffs_status", division = "div_status", top = "seed1_status")
VAL <- c(1L, -1L, 0L); BIT <- c(1L, 2L, 4L) # home win, away win, tie; BIT is how the file writes them
base <- g[, c("game_type", "week", "away_team", "home_team", "result")]
open <- which(is.na(g$result)); week <- if (length(open)) min(g$week[open]) else NA
open <- open[g$week[open] == week]; n <- length(open)

# m: one row per set; its columns are positions in `open`. v: the value index (1 to 3) of each. Returns sets x teams x goals codes.
ask <- function(m, v) {
  out <- list()
  for (from in seq(1, nrow(m), by = 1500)) {
    k <- from:min(nrow(m), from + 1499); x <- base[rep(seq_len(nrow(base)), length(k)), ]
    x$sim <- rep(seq_along(k), each = nrow(base)); off <- (seq_along(k) - 1L) * nrow(base)
    for (j in seq_len(ncol(m))) x$result[off + open[m[k, j]]] <- VAL[v[k, j]]
    s <- as.data.frame(suppressWarnings(nflseedR::nfl_clinching_status(x, search = TRUE, verbosity = "NONE")))
    if (nrow(s) != 32 * length(k)) stop("unexpected answer from nflseedR")
    s$sim <- s$sim + from - 1L; out[[length(out) + 1]] <- s[c("sim", "team", GOALS)]
  }
  do.call(rbind, out)
}
now <- as.data.frame(nflseedR::nfl_clinching_status(data.frame(season = season_, base), search = TRUE, verbosity = "NONE"))
found <- new.env(); add <- function(key, set) assign(key, c(get0(key, found, inherits = FALSE), list(set)), found)
# A set is a named integer: names are positions in `open`, values are BIT codes. Is one already found inside this one?
within <- function(key, set) any(vapply(get0(key, found, inherits = FALSE), function(s) all(names(s) %in% names(set)) && all(set[names(s)] == s), TRUE))
# Earlier in the season a proof takes longer, so the next size is only tried when it should fit in BUDGET seconds; `upTo`
# tells the page how far this went.
BUDGET <- as.numeric(Sys.getenv("SCENARIO_SECONDS", "150")); t0 <- proc.time()[[3]]; last <- NULL; up_to <- 0
for (size in seq_len(min(4, n))) {
  rows_now <- choose(n, size) * (if (size < 4) 3 else 2)^size; spent <- proc.time()[[3]] - t0
  if (!is.null(last) && size > 2 && spent + last * rows_now > BUDGET) break
  games <- t(utils::combn(n, size)); vals <- as.matrix(expand.grid(rep(list(if (size < 4) 1:3 else 1:2), size)))
  m <- games[rep(seq_len(nrow(games)), each = nrow(vals)), , drop = FALSE]; v <- vals[rep(seq_len(nrow(vals)), nrow(games)), , drop = FALSE]
  s <- ask(m, v)
  for (goal in names(GOALS)) for (how in c("clinched", "eliminated")) {
    hit <- s[s[[GOALS[[goal]]]] == how & s$team %in% now$team[now[[GOALS[[goal]]]] %in% c("alive", "undecided")], ]
    for (r in seq_len(nrow(hit))) {
      k <- hit$sim[r]; set <- stats::setNames(BIT[v[k, ]], m[k, ]); key <- paste(hit$team[r], goal, how)
      if (!within(key, set)) add(key, set)
    }
  }
  last <- (proc.time()[[3]] - t0 - spent) / rows_now; up_to <- size
}
# "A win" and "a tie" with everything else the same become one line, "a win or tie".
merge_sets <- function(sets) {
  repeat {
    done <- TRUE
    for (i in seq_along(sets)) for (j in seq_along(sets)) if (done && i < j && setequal(names(sets[[i]]), names(sets[[j]]))) {
      b <- sets[[j]][names(sets[[i]])]; d <- which(sets[[i]] != b)
      if (length(d) == 1) { sets[[i]][d] <- bitwOr(sets[[i]][d], b[d]); sets[[j]] <- NULL; done <- FALSE }
    }
    if (done) return(sets)
  }
}
rows <- c()
for (key in sort(ls(found))) {
  sets <- merge_sets(get(key, found)); p <- strsplit(key, " ")[[1]]
  txt <- vapply(sets, function(s) paste0("[", paste(sprintf("[%d,%d]", as.integer(names(s)) - 1L, s), collapse = ","), "]"), "")
  rows <- c(rows, sprintf('  {"team": "%s", "goal": "%s", "how": "%s", "sets": [%s]}', p[1], p[2], p[3], paste(txt, collapse = ",")))
}
done <- g[!is.na(g$result), ]; done <- done[order(done$game_id), ]
writeLines(c("{", sprintf(' "source": "nflseedR %s",', utils::packageVersion("nflseedR")), sprintf(' "season": %d,', season_),
  sprintf(' "week": %s,', if (is.na(week)) "null" else week), sprintf(' "upTo": %d,', up_to), sprintf(' "games": [%s],', paste(sprintf('"%s"', g$game_id[open]), collapse = ", ")),
  ' "rows": [', paste(rows, collapse = ",\n"), " ],", ' "results": {', paste(sprintf('  "%s": %d', done$game_id, done$result), collapse = ",\n"), " }", "}"), a[3])
cat(sprintf("week %s, %d open games, up to %d results: %d lines for %d teams\n", week, n, up_to, length(rows), length(unique(sub(" .*", "", ls(found))))))
