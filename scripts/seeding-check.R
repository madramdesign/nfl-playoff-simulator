# Hard cases for the playoff seeds and the draft order, answered by nflseedR (MIT, https://nflseedr.com), to hold the engine
# to (test/seeding.test.js, DEC-087). Run by hand, only if the league changes a tiebreaker:
#   Rscript scripts/seeding-check.R <games.csv> test/fixtures/seeding.json
# It plays random endings of five seasons, asks nflseedR for every seed and draft place, and keeps the endings that between
# them use each tiebreaker step most. 2022 is left out: a cancelled game gave two clubs 16 games, which cannot happen here.
suppressMessages({library(nflseedR); library(data.table)})
a <- commandArgs(TRUE); set.seed(20270102)
g <- fread(a[1], na.strings = c("", "NA"))[game_type == "REG" & season %in% c(2021, 2023:2026)]
for (c in c("away_team", "home_team")) g[[c]] <- sub("^OAK$", "LV", g[[c]])
N <- 3000; real <- c(2021, 2023:2025)
G <- rbindlist(lapply(seq_len(N), function(i) {
  y <- if (i <= 4) real[i] else sample(unique(g$season), 1); s <- copy(g[season == y])
  from <- if (i <= 4) 99 else c(1, 17, 15)[i %% 3 + 1]; w <- which(s$week >= from | is.na(s$home_score)); m <- length(w)
  if (m) { d <- round(rnorm(m, 1.5, 13)); d[d == 0 & runif(m) < .8] <- 3; tot <- pmax(round(rnorm(m, 44, 9)), abs(d)); tot <- tot + (tot + d) %% 2
    s$home_score[w] <- (tot + d) / 2; s$away_score[w] <- (tot - d) / 2 }
  data.table(sim = i, yr = y, game_type = "REG", week = s$week, away_team = s$away_team, home_team = s$home_team,
    away_score = s$away_score, home_score = s$home_score, result = s$home_score - s$away_score) }))
S <- as.data.table(nfl_standings(G, ranks = "DRAFT", tiebreaker_depth = "POINTS", verbosity = "NONE"))
# an ending a coin decided has no right answer
steps <- melt(S, "sim", c("div_tie_broken_by", "conf_tie_broken_by", "draft_tie_broken_by"), value.name = "how")[!is.na(how)]
steps[, how := paste(substr(variable, 1, 4), how)]
coin <- unique(steps[grepl("Coin", how), sim]); pick <- 1:4; seen <- steps[sim %in% pick, .N, by = how]
steps <- steps[!sim %in% coin]
while (length(pick) < 40) { n <- steps[sim %in% pick, .N, by = how]; x <- merge(unique(steps[!sim %in% pick, .(sim, how)]), n, by = "how", all.x = TRUE)
  x[is.na(N), N := 0]; pick <- c(pick, x[, .(v = sum(1 / (1 + N)^2)), by = sim][order(-v)]$sim[1]) }
q <- function(x) paste0('"', x, '"', collapse = ",")
yrs <- sort(unique(G[sim %in% pick]$yr))
sch <- sapply(yrs, function(y) { s <- g[season == y]; sprintf('  "%d": [%s]', y, q(paste(s$away_team, s$home_team))) })
end <- sapply(pick, function(i) { s <- G[sim == i]; t <- S[sim == i]; c1 <- function(k) q(t[conf == k & conf_rank <= 7][order(conf_rank)]$team)
  out <- t[!(conf_rank <= 7)][order(draft_rank)]$team
  sprintf('  {"season": %d, "real": %s, "afc": [%s], "nfc": [%s], "draft": [%s], "scores": [%s]}', s$yr[1], tolower(i <= 4), c1("AFC"), c1("NFC"), q(out), paste(s$away_score, s$home_score, sep = ",", collapse = ",")) })
n <- sort(table(steps[sim %in% pick]$how))
writeLines(c("{", sprintf(' "source": "nflseedR %s",', packageVersion("nflseedR")), ' "steps": {', paste(sprintf('  "%s": %d', names(n), n), collapse = ",\n"), " },",
  ' "schedules": {', paste(sch, collapse = ",\n"), " },", ' "endings": [', paste(end, collapse = ",\n"), " ]", "}"), a[2])
