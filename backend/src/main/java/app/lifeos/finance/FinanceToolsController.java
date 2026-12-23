package app.lifeos.finance;

import app.lifeos.ai.AiGateway;
import app.lifeos.ai.LlmClient;
import app.lifeos.common.*;
import app.lifeos.workspace.WorkspaceService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Insights, statement import, debt planning and the opt-in AI summary. Private to the signed-in user. */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/finance")
public class FinanceToolsController {
    private final JdbcClient jdbc; private final WorkspaceService workspaces; private final UserZone zones; private final AiGateway gateway;
    public FinanceToolsController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones, AiGateway gateway) { this.jdbc = jdbc; this.workspaces = workspaces; this.zones = zones; this.gateway = gateway; }

    private UUID user(Jwt j, UUID ws, String role) { UUID u = UUID.fromString(j.getSubject()); workspaces.requireRole(ws, u, role); return u; }
    private static String currency(String c) { String v = c == null ? "INR" : c.trim().toUpperCase(); if (!v.matches("[A-Z]{3}")) throw bad("currency must be three letters"); return v; }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }

    private List<FinanceMath.Txn> txns(UUID ws, UUID u, String cur, LocalDate from) {
        return jdbc.sql("select id, txn_date, type, amount, category, note from fin_transactions where user_id = ? and workspace_id = ? and currency = ? and txn_date >= ? order by txn_date").param(u).param(ws).param(cur).param(from).query()
            .listOfRows().stream().map(r -> new FinanceMath.Txn(r.get("id").toString(), ((java.sql.Date) r.get("txn_date")).toLocalDate(), (String) r.get("type"), (BigDecimal) r.get("amount"), (String) r.get("category"), (String) r.get("note"))).toList();
    }

    @GetMapping("/categories")
    Map<String, Object> categories(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = user(j, ws, "viewer");
        var expense = new LinkedHashSet<String>(); var income = new LinkedHashSet<String>();
        for (var r : jdbc.sql("select type, category, count(*) n from fin_transactions where user_id = ? and workspace_id = ? and type <> 'transfer' and category <> 'Uncategorised' group by 1,2 order by 3 desc").param(u).param(ws).query().listOfRows())
            ("income".equals(r.get("type")) ? income : expense).add((String) r.get("category"));
        expense.addAll(FinanceMath.EXPENSE_CATEGORIES); income.addAll(FinanceMath.INCOME_CATEGORIES);
        return Map.of("expense", expense, "income", income);
    }

    @GetMapping("/insights")
    Map<String, Object> insights(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) String currency) {
        UUID u = user(j, ws, "viewer"); String cur = currency(currency); LocalDate today = zones.today(u); var t = txns(ws, u, cur, today.minusYears(2));
        Map<String, Object> o = new LinkedHashMap<>(); o.put("currency", cur); o.put("forecast", FinanceMath.forecast(t, today));
        o.put("rising", FinanceMath.rising(t, today)); o.put("repeating", FinanceMath.repeating(t)); o.put("duplicates", FinanceMath.duplicates(t.stream().filter(x -> x.date().isAfter(today.minusDays(92))).toList()));
        o.put("suggestedBudgets", FinanceMath.suggestBudgets(t, today));
        BigDecimal fund = jdbc.sql("select coalesce(sum(saved),0) from fin_goals where user_id = ? and workspace_id = ? and kind = 'emergency' and currency = ?").param(u).param(ws).param(cur).query(BigDecimal.class).single();
        BigDecimal spend = (BigDecimal) ((Map<?, ?>) o.get("forecast")).get("averageExpense");
        o.put("emergencyFund", fund); o.put("emergencyMonths", spend.signum() == 0 ? null : fund.divide(spend, 1, java.math.RoundingMode.HALF_UP));
        o.put("disclaimer", FinanceController.DISCLAIMER);
        return o;
    }

    @PostMapping("/debt-plan")
    Map<String, Object> debtPlan(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = user(j, ws, "viewer"); String cur = currency((String) b.get("currency"));
        BigDecimal extra; try { extra = new BigDecimal(String.valueOf(b.getOrDefault("extra", "0"))); } catch (NumberFormatException e) { throw bad("extra must be a number"); }
        if (extra.signum() < 0) throw bad("extra cannot be negative");
        List<FinanceMath.Debt> debts = new ArrayList<>();
        for (var l : jdbc.sql("select name, principal, annual_rate, tenure_months, paid_months from fin_loans where user_id = ? and workspace_id = ? and currency = ?").param(u).param(ws).param(cur).query().listOfRows()) {
            BigDecimal bal = (BigDecimal) l.get("principal"), rate = (BigDecimal) l.get("annual_rate"), emi = FinanceController.emi(bal, rate, (Integer) l.get("tenure_months"));
            for (int k = 0; k < Math.min((Integer) l.get("paid_months"), (Integer) l.get("tenure_months")); k++) bal = bal.add(bal.multiply(rate).divide(BigDecimal.valueOf(1200), 2, java.math.RoundingMode.HALF_UP)).subtract(emi).max(BigDecimal.ZERO);
            debts.add(new FinanceMath.Debt((String) l.get("name"), bal, rate, emi));
        }
        if (debts.stream().noneMatch(d -> d.balance().signum() > 0)) throw bad("Add a loan with an amount still owed first");
        return Map.of("currency", cur, "highestRateFirst", FinanceMath.payoff(debts, extra, true), "smallestFirst", FinanceMath.payoff(debts, extra, false),
            "note", "Assumes fixed rates, monthly interest and no prepayment charges. " + FinanceController.DISCLAIMER);
    }

    /** Preview with dryRun=true. Entries already recorded with the same date, direction, amount and narration are skipped. */
    @PostMapping("/statement")
    @Transactional
    Map<String, Object> statement(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b, @RequestParam(defaultValue = "false") boolean dryRun) {
        UUID u = user(j, ws, "member"); String cur = currency((String) b.get("currency")), text = String.valueOf(b.getOrDefault("csv", ""));
        if (text.length() > 3_000_000) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "File too large");
        if (text.startsWith("PK") || text.startsWith("%PDF")) throw bad("This is not a CSV file. In your bank's site or a spreadsheet app, download or save the statement as CSV.");
        UUID account = null;
        if (b.get("accountId") != null && !b.get("accountId").toString().isBlank()) {
            try { account = UUID.fromString(b.get("accountId").toString()); } catch (IllegalArgumentException e) { throw bad("accountId must be an id"); }
            cur = jdbc.sql("select trim(currency) from fin_accounts where id = ? and user_id = ? and workspace_id = ?").param(account).param(u).param(ws).query(String.class).optional().orElseThrow(() -> bad("accountId does not exist in this workspace"));   // entries take the account's currency
        }
        StatementParser.Parsed p; try { p = StatementParser.parse(text); } catch (IllegalArgumentException e) { throw bad(e.getMessage()); }
        Map<String, String> learned = new HashMap<>(); Map<String, Integer> have = new HashMap<>();
        for (var t : txns(ws, u, cur, LocalDate.of(1970, 1, 1))) {
            if (t.category() != null && !"Uncategorised".equals(t.category()) && !FinanceMath.merchant(t.note()).isEmpty()) learned.put(FinanceMath.merchant(t.note()), t.category());
            have.merge(key(t.date(), t.type(), t.amount(), t.note()), 1, Integer::sum);
        }
        List<Map<String, Object>> fresh = new ArrayList<>(); int skipped = 0; final String money = cur;
        for (var r : p.rows()) {
            String k = key(r.date(), r.type(), r.amount(), r.note());
            if (have.getOrDefault(k, 0) > 0) { have.merge(k, -1, Integer::sum); skipped++; continue; }   // one existing entry hides one line
            fresh.add(Map.of("date", r.date().toString(), "type", r.type(), "amount", r.amount(), "note", r.note(), "category", FinanceMath.categorise(r.note(), r.type(), learned)));
        }
        if (!dryRun) for (var r : fresh) jdbc.sql("insert into fin_transactions(workspace_id, user_id, account_id, txn_date, type, amount, currency, category, note) values (?,?,?,cast(? as date),?,?,?,?,?)")
            .param(ws).param(u).param(account).param(r.get("date")).param(r.get("type")).param(r.get("amount")).param(money).param(r.get("category")).param(r.get("note")).update();
        return Map.of("dryRun", dryRun, "found", p.rows().size(), "added", dryRun ? 0 : fresh.size(), "new", fresh.size(), "alreadyRecorded", skipped, "errors", p.errors(), "preview", fresh.stream().limit(50).toList());
    }
    private static String key(LocalDate d, String type, BigDecimal amount, String note) { return d + "|" + type + "|" + amount.stripTrailingZeros().toPlainString() + "|" + (note == null ? "" : note.replaceAll("\\s+", " ").trim().toLowerCase()); }

    // ---- AI, only after an explicit opt-in ----
    private boolean aiOn(UUID u) { return jdbc.sql("select coalesce((select ai_enabled from fin_settings where user_id = ?), false)").param(u).query(Boolean.class).single(); }

    @GetMapping("/settings") Map<String, Object> settings(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) { return Map.of("aiEnabled", aiOn(user(j, ws, "viewer"))); }
    @PutMapping("/settings") Map<String, Object> saveSettings(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = user(j, ws, "viewer");
        jdbc.sql("insert into fin_settings(user_id, ai_enabled) values (?, ?) on conflict (user_id) do update set ai_enabled = excluded.ai_enabled").param(u).param(Boolean.TRUE.equals(b.get("aiEnabled"))).update();
        return Map.of("aiEnabled", aiOn(u));
    }

    /** Sends monthly totals by category and budgets to the person's AI provider. No account names, narrations or account numbers. */
    @PostMapping("/ai-summary")
    Map<String, Object> aiSummary(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, Object> b) {
        UUID u = user(j, ws, "viewer"); if (!aiOn(u)) throw new ApiException(HttpStatus.CONFLICT, "Turn on AI for finance first");
        String cur = currency((String) b.get("currency")); LocalDate today = zones.today(u);
        var lines = jdbc.sql("select to_char(txn_date, 'YYYY-MM') m, type, category, sum(amount) total from fin_transactions where user_id = ? and workspace_id = ? and currency = ? and type <> 'transfer' and txn_date >= ? group by 1,2,3 order by 1,2,4 desc limit 200")
            .param(u).param(ws).param(cur).param(today.withDayOfMonth(1).minusMonths(3)).query().listOfRows().stream().map(r -> r.get("m") + " " + r.get("type") + " " + r.get("category") + " " + r.get("total")).toList();
        if (lines.isEmpty()) throw bad("Add some entries first");
        var budgets = jdbc.sql("select category, period, amount from fin_budgets where user_id = ? and workspace_id = ? and currency = ?").param(u).param(ws).param(cur).query().listOfRows().stream().map(r -> r.get("period") + " budget " + r.get("category") + " " + r.get("amount")).toList();
        var reply = gateway.complete(u, ws, "chat", "finance summary", List.of(
            new LlmClient.Msg("system", "You explain a person's own spending totals in plain language. Use only the numbers given. Say what changed, which budgets are over or close, and up to three practical ideas. Do not give investment, tax or legal advice. At most 180 words."),
            new LlmClient.Msg("user", "Currency " + cur + ". Today " + today + ". The current month is incomplete.\n" + String.join("\n", lines) + "\n" + String.join("\n", budgets))), 700, 0.3, false);
        return Map.of("text", reply.text(), "provider", reply.provider());
    }
}
