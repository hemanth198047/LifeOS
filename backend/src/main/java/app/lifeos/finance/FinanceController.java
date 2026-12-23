package app.lifeos.finance;

import app.lifeos.common.*;
import app.lifeos.workspace.WorkspaceService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;
import java.util.stream.Stream;
import org.springframework.http.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * Personal finance planning (not accounting). Private to the signed-in user. Amounts are exact decimals with an explicit currency and are never
 * converted between currencies (no exchange rates are assumed). No bank credentials, no payments, no investment advice.
 */
@RestController
@RequestMapping("/api/v1/workspaces/{ws}/finance")
public class FinanceController extends ResourceController {
    static final String DISCLAIMER = "Planning aid only. Figures come from what you entered, are not converted between currencies, and are not financial, tax or investment advice.";
    private final UserZone zones;
    private final Map<String, Res> R = Map.of(
        "accounts", Res.of("fin_accounts", "name:text", "kind:text", "currency:char(3)", "balance:numeric", "balance_set_at:timestamptz").personal().archivable().required("name").order("name").build(),
        "transactions", Res.of("fin_transactions", "account_id:uuid", "to_account_id:uuid", "document_id:uuid", "txn_date:date", "type:text", "amount:numeric", "currency:char(3)", "category:text", "note:text").personal().required("txnDate", "type", "amount").filters("type", "category").search("category", "note").order("txn_date desc, created_at desc").refs("account_id", "fin_accounts", "to_account_id", "fin_accounts", "document_id", "documents").build(),
        "budgets", Res.of("fin_budgets", "period:text", "category:text", "amount:numeric", "currency:char(3)").personal().required("period", "category", "amount").order("period, category").build(),
        "recurring", Res.of("fin_recurring", "kind:text", "name:text", "amount:numeric", "currency:char(3)", "category:text", "cycle:text", "next_due:date", "remind_days_before:int", "active:boolean", "notes:text", "document_id:uuid").personal().required("name").filters("kind").order("next_due nulls last, name").refs("document_id", "documents").build(),
        "goals", Res.of("fin_goals", "kind:text", "name:text", "target:numeric", "saved:numeric", "currency:char(3)", "target_date:date", "notes:text", "done:boolean").personal().required("name", "target").filters("kind").order("done, target_date nulls last").build(),
        "loans", Res.of("fin_loans", "name:text", "principal:numeric", "annual_rate:numeric", "tenure_months:int", "start_date:date", "currency:char(3)", "paid_months:int").personal().required("name", "principal", "tenureMonths", "startDate").order("start_date").build());
    public FinanceController(JdbcClient jdbc, WorkspaceService workspaces, UserZone zones) { super(jdbc, workspaces); this.zones = zones; }
    @Override protected Map<String, Res> resources() { return R; }

    private static Map<String, Object> upper(Map<String, Object> b) { Map<String, Object> m = new HashMap<>(b); if (m.get("currency") != null) m.put("currency", m.get("currency").toString().trim().toUpperCase()); return m; }

    @GetMapping("/{res}") List<Map<String, Object>> list(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @RequestParam Map<String, String> q) {
        var rows = doList(j, ws, res, q);
        if ("accounts".equals(res)) {   // show the balance including entries added since it was typed
            var now = new HashMap<Object, Object>();
            jdbc.sql("select id, balance from fin_account_balances where workspace_id = ? and user_id = ?").param(ws).param(uid(j)).query().listOfRows().forEach(r -> now.put(r.get("id"), r.get("balance")));
            rows.forEach(r -> r.put("balance", now.getOrDefault(r.get("id"), r.get("balance"))));
        }
        if ("loans".equals(res)) rows.forEach(r -> r.put("emi", emi((BigDecimal) r.get("principal"), (BigDecimal) r.get("annualRate"), (Integer) r.get("tenureMonths"))));
        return rows; }
    @PostMapping("/{res}") Map<String, Object> create(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @RequestBody Map<String, Object> b) { var v = checked(res, upper(b), true); if ("transactions".equals(res)) sameCurrency(uid(j), ws, v); return doCreate(j, ws, res, v); }
    @PatchMapping("/{res}/{id}") void patch(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @PathVariable UUID id, @RequestBody Map<String, Object> b) { var v = checked(res, upper(b), false); if ("transactions".equals(res)) sameCurrency(uid(j), ws, v); doPatch(j, ws, res, id, v); }
    @DeleteMapping("/{res}/{id}") void delete(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable String res, @PathVariable UUID id) { doDelete(j, ws, res, id); }

    private static Map<String, Object> checked(String res, Map<String, Object> b, boolean creating) {
        b.remove("balanceSetAt");
        if ("accounts".equals(res) && !creating && b.get("balance") != null) b.put("balanceSetAt", java.time.OffsetDateTime.now().toString());   // a typed balance is true as of now
        if ("transactions".equals(res) && "transfer".equals(b.get("type"))) {
            Object from = b.get("accountId"), to = b.get("toAccountId");
            if (from == null || to == null || from.toString().isBlank() || to.toString().isBlank() || from.equals(to)) throw new ApiException(HttpStatus.BAD_REQUEST, "A transfer needs two different accounts");
            b.putIfAbsent("category", "Transfer");
        }
        return b;
    }

    /** Nothing is converted, so a transfer only works between accounts that share a currency. */
    private void sameCurrency(UUID u, UUID ws, Map<String, Object> b) {
        if (!"transfer".equals(b.get("type"))) return;
        var found = jdbc.sql("select trim(currency) from fin_accounts where user_id = ? and workspace_id = ? and cast(id as text) in (?, ?)").param(u).param(ws).param(b.get("accountId").toString()).param(b.get("toAccountId").toString()).query(String.class).list();
        if (found.stream().distinct().count() > 1) throw new ApiException(HttpStatus.BAD_REQUEST, "Both accounts must use the same currency");
        if (!found.isEmpty()) b.put("currency", found.get(0));
    }

    static BigDecimal emi(BigDecimal p, BigDecimal annualRate, int n) {
        if (annualRate.signum() == 0) return p.divide(BigDecimal.valueOf(n), 2, RoundingMode.HALF_UP);
        double r = annualRate.doubleValue() / 1200.0, f = Math.pow(1 + r, n);
        return BigDecimal.valueOf(p.doubleValue() * r * f / (f - 1)).setScale(2, RoundingMode.HALF_UP);
    }

    /** Amortisation schedule and remaining principal. */
    @GetMapping("/loans/{id}/schedule")
    Map<String, Object> schedule(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer");
        var l = jdbc.sql("select principal, annual_rate, tenure_months, start_date, paid_months, currency from fin_loans where id = ? and workspace_id = ? and user_id = ?").param(id).param(ws).param(u).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Loan"));
        BigDecimal bal = (BigDecimal) l.get("principal"), rate = (BigDecimal) l.get("annual_rate"); int n = (Integer) l.get("tenure_months"), paid = (Integer) l.get("paid_months");
        BigDecimal pay = emi(bal, rate, n), r = rate.divide(BigDecimal.valueOf(1200), 10, RoundingMode.HALF_UP), totalInterest = BigDecimal.ZERO; LocalDate start = ((java.sql.Date) l.get("start_date")).toLocalDate();
        List<Map<String, Object>> rows = new ArrayList<>(); BigDecimal remainingAfterPaid = bal;
        for (int k = 1; k <= n; k++) {
            BigDecimal interest = bal.multiply(r).setScale(2, RoundingMode.HALF_UP), principal = k == n ? bal : pay.subtract(interest).min(bal);
            bal = bal.subtract(principal); totalInterest = totalInterest.add(interest); if (k == paid) remainingAfterPaid = bal;
            rows.add(Map.of("n", k, "date", start.plusMonths(k).toString(), "payment", principal.add(interest), "principal", principal, "interest", interest, "balance", bal));
        }
        return Map.of("emi", pay, "totalInterest", totalInterest, "remainingPrincipal", paid == 0 ? l.get("principal") : remainingAfterPaid, "currency", String.valueOf(l.get("currency")).trim(), "schedule", rows, "note", DISCLAIMER + " Fixed-rate, monthly compounding assumed; your lender's schedule may differ.");
    }

    /** Mark a recurring item paid: moves next_due forward by its cycle (or deactivates one-offs) and can record the expense. */
    @PostMapping("/recurring/{id}/paid")
    @Transactional
    Map<String, Object> paid(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @PathVariable UUID id, @RequestParam(defaultValue = "false") boolean record) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member");
        var r = jdbc.sql("select name, amount, currency, category, cycle, next_due, kind from fin_recurring where id = ? and workspace_id = ? and user_id = ? for update").param(id).param(ws).param(u).query().listOfRows().stream().findFirst().orElseThrow(() -> ApiException.notFound("Item"));
        LocalDate due = r.get("next_due") == null ? zones.today(u) : ((java.sql.Date) r.get("next_due")).toLocalDate(); String cycle = (String) r.get("cycle");
        LocalDate next = switch (cycle) { case "weekly" -> due.plusWeeks(1); case "monthly" -> due.plusMonths(1); case "quarterly" -> due.plusMonths(3); case "yearly" -> due.plusYears(1); default -> null; };
        jdbc.sql("update fin_recurring set next_due = ?, active = ? where id = ?").param(next).param(next != null).param(id).update();
        if (record && r.get("amount") != null) jdbc.sql("insert into fin_transactions(workspace_id, user_id, txn_date, type, amount, currency, category, note) values (?,?,?,'expense',?,?,?,?)")
            .param(ws).param(u).param(zones.today(u)).param(r.get("amount")).param(String.valueOf(r.get("currency")).trim()).param(r.get("category") == null ? r.get("kind") : r.get("category")).param(r.get("name")).update();
        return Map.of("nextDue", next == null ? "" : next.toString());
    }

    /** Month overview (default: current month in your zone): per-currency totals, category spend vs budget, last six months cash flow, net worth, what is due soon. */
    @GetMapping("/overview")
    Map<String, Object> overview(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestParam(required = false) String month) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); LocalDate today = zones.today(u);
        YearMonth ym = month == null ? YearMonth.from(today) : YearMonth.parse(month); LocalDate from = ym.atDay(1), to = ym.atEndOfMonth();
        Map<String, Object> o = new LinkedHashMap<>(); o.put("month", ym.toString()); o.put("disclaimer", DISCLAIMER);
        o.put("totals", Crud.rows(jdbc.sql("select trim(currency) currency, type, sum(amount) total from fin_transactions where user_id = ? and workspace_id = ? and type <> 'transfer' and txn_date between ? and ? group by 1,2 order by 1,2").param(u).param(ws).param(from).param(to).query().listOfRows()));
        o.put("byCategory", Crud.rows(jdbc.sql("select trim(currency) currency, category, sum(amount) spent from fin_transactions where user_id = ? and workspace_id = ? and type = 'expense' and txn_date between ? and ? group by 1,2 order by 3 desc").param(u).param(ws).param(from).param(to).query().listOfRows()));
        o.put("budgetVariance", Crud.rows(jdbc.sql("""
            select trim(b.currency) currency, b.category, b.period, b.amount budget,
                   coalesce((select sum(t.amount) from fin_transactions t where t.user_id = b.user_id and t.workspace_id = b.workspace_id and t.type = 'expense' and t.currency = b.currency and lower(t.category) = lower(b.category)
                             and t.txn_date between case when b.period = 'annual' then make_date(?, 1, 1) else ? end and case when b.period = 'annual' then make_date(?, 12, 31) else ? end), 0) spent
            from fin_budgets b where b.user_id = ? and b.workspace_id = ? order by b.period, b.category""").param(ym.getYear()).param(from).param(ym.getYear()).param(to).param(u).param(ws).query().listOfRows()));
        o.put("cashFlow", Crud.rows(jdbc.sql("select to_char(txn_date, 'YYYY-MM') as month, trim(currency) currency, sum(amount) filter (where type = 'income') income, sum(amount) filter (where type = 'expense') expense from fin_transactions where user_id = ? and workspace_id = ? and txn_date >= ? and txn_date <= ? group by 1,2 order by 1,2").param(u).param(ws).param(ym.minusMonths(5).atDay(1)).param(to).query().listOfRows()));
        o.put("netWorth", Crud.rows(jdbc.sql("select trim(currency) currency, sum(case when kind in ('card','loan','other_liability') then -balance else balance end) net, sum(case when kind in ('card','loan','other_liability') then 0 else balance end) assets, sum(case when kind in ('card','loan','other_liability') then balance else 0 end) liabilities from fin_account_balances where user_id = ? and workspace_id = ? and archived_at is null group by 1").param(u).param(ws).query().listOfRows()));
        o.put("dueSoon", Crud.rows(jdbc.sql("select id, kind, name, amount, trim(currency) currency, next_due from fin_recurring where user_id = ? and workspace_id = ? and active and next_due <= ? order by next_due limit 20").param(u).param(ws).param(today.plusDays(30)).query().listOfRows()));
        return o;
    }

    @GetMapping(value = "/transactions/export.csv", produces = "text/csv")
    ResponseEntity<String> export(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "viewer"); StringBuilder sb = new StringBuilder("date,type,amount,currency,category,note\n");
        for (var r : jdbc.sql("select txn_date, type, amount, trim(currency) currency, category, note from fin_transactions where user_id = ? and workspace_id = ? order by txn_date, created_at").param(u).param(ws).query().listOfRows())
            sb.append(Stream.of("txn_date", "type", "amount", "currency", "category", "note").map(k -> Csv.cell(r.get(k))).reduce((a, c) -> a + "," + c).orElse("")).append('\n');
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=transactions.csv").header("X-Content-Type-Options", "nosniff").body(sb.toString());
    }

    /** CSV import: date,type,amount,currency,category,note. Preview with ?dryRun=true. Bad rows are reported, not silently dropped. */
    @PostMapping("/transactions/import")
    @Transactional
    Map<String, Object> importCsv(@AuthenticationPrincipal Jwt j, @PathVariable UUID ws, @RequestBody Map<String, String> b, @RequestParam(defaultValue = "false") boolean dryRun) {
        UUID u = uid(j); workspaces.requireRole(ws, u, "member"); String text = b.getOrDefault("csv", ""); if (text.length() > 3_000_000) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "File too large");
        List<List<String>> rows = Csv.parse(text); if (rows.size() < 2) throw new ApiException(HttpStatus.BAD_REQUEST, "CSV needs a header and rows");
        List<String> head = rows.get(0).stream().map(h -> h.trim().toLowerCase()).toList(); for (String need : List.of("date", "type", "amount")) if (!head.contains(need)) throw new ApiException(HttpStatus.BAD_REQUEST, "CSV needs a '" + need + "' column");
        List<Map<String, Object>> valid = new ArrayList<>(); List<String> errors = new ArrayList<>(); int line = 1;
        for (var row : rows.subList(1, Math.min(rows.size(), 10001))) {
            line++; Map<String, String> m = new HashMap<>(); for (int i = 0; i < head.size() && i < row.size(); i++) if (!row.get(i).isBlank()) m.put(head.get(i), row.get(i).trim());
            try {
                String type = String.valueOf(m.get("type")).toLowerCase(); if (!type.equals("income") && !type.equals("expense")) throw new IllegalArgumentException("type");
                LocalDate d = LocalDate.parse(String.valueOf(m.get("date"))); BigDecimal amt = new BigDecimal(String.valueOf(m.get("amount")).replace(",", "")); if (amt.signum() <= 0 || amt.scale() > 2) throw new IllegalArgumentException("amount");
                String cur = m.get("currency") == null ? null : m.get("currency").toUpperCase(); if (cur != null && !cur.matches("[A-Z]{3}")) throw new IllegalArgumentException("currency");
                Map<String, Object> t = new HashMap<>(); t.put("txnDate", d.toString()); t.put("type", type); t.put("amount", amt.toPlainString()); if (cur != null) t.put("currency", cur); if (m.get("category") != null) t.put("category", m.get("category")); if (m.get("note") != null) t.put("note", m.get("note"));
                valid.add(t);
            } catch (Exception e) { if (errors.size() < 20) errors.add("line " + line + ": invalid " + (e.getMessage() != null && e.getMessage().length() < 12 ? e.getMessage() : "value")); }
        }
        int ok = valid.size(); if (!dryRun) for (var t : valid) R.get("transactions").create(jdbc, ws, u, t);
        return Map.of("imported", dryRun ? 0 : ok, "valid", ok, "errors", errors, "dryRun", dryRun);
    }
}
