package app.lifeos.finance;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/** Deterministic finance calculations. No AI, no currency conversion: callers pass one currency at a time. */
public final class FinanceMath {
    private FinanceMath() {}
    public record Txn(String id, LocalDate date, String type, BigDecimal amount, String category, String note) {}
    public record Debt(String name, BigDecimal balance, BigDecimal annualRate, BigDecimal payment) {}

    public static final List<String> EXPENSE_CATEGORIES = List.of("Food", "Groceries", "Transport", "Fuel", "Shopping", "Bills", "Rent", "EMI", "Health", "Education", "Entertainment", "Subscriptions", "Travel", "Insurance", "Tax", "Family", "Investment", "Other");
    public static final List<String> INCOME_CATEGORIES = List.of("Salary", "Business", "Interest", "Refund", "Gift", "Rental", "Other income");

    private static final Map<Pattern, String> KEYWORDS = new LinkedHashMap<>();
    static {
        rule("Salary", "salary|payroll"); rule("Interest", "interest|int\\.pd"); rule("Refund", "refund|reversal|cashback");
        rule("EMI", "\\bemi\\b|loan"); rule("Rent", "\\brent\\b"); rule("Insurance", "insurance|premium|\\blic\\b"); rule("Tax", "\\btax\\b|\\bgst\\b|\\btds\\b");
        rule("Investment", "\\bsip\\b|mutual fund|zerodha|groww|\\bppf\\b|\\bnps\\b");
        rule("Subscriptions", "netflix|spotify|hotstar|prime video|youtube premium|apple\\.com|google one|subscription");
        rule("Food", "swiggy|zomato|restaurant|cafe|hotel|dominos|pizza|kfc|mcdonald|biryani|bakery");
        rule("Groceries", "grocery|bigbasket|blinkit|zepto|instamart|dmart|supermarket|kirana|\\bmart\\b");
        rule("Fuel", "petrol|diesel|fuel|\\bhpcl\\b|\\bbpcl\\b|indian ?oil");
        rule("Transport", "uber|\\bola\\b|rapido|metro|irctc|redbus|fastag|parking|toll");
        rule("Travel", "makemytrip|goibibo|indigo|air ?india|flight|booking\\.com|oyo");
        rule("Bills", "electricity|bescom|water bill|gas|broadband|airtel|\\bjio\\b|vodafone|recharge|postpaid");
        rule("Health", "pharmacy|medical|hospital|clinic|apollo|1mg|pharmeasy|doctor");
        rule("Education", "school|college|tuition|course|udemy|fees");
        rule("Shopping", "amazon|flipkart|myntra|ajio|meesho|shopping|store");
        rule("Entertainment", "bookmyshow|\\bpvr\\b|inox|cinema|movie|steam");
    }
    private static void rule(String category, String regex) { KEYWORDS.put(Pattern.compile(regex), category); }

    /** The shop or person in a bank narration: letters only, without payment-rail words and reference numbers. */
    public static String merchant(String note) {
        if (note == null) return "";
        String s = note.toLowerCase(Locale.ROOT).replaceAll("@[a-z]+", " ").replaceAll("[^a-z]+", " ");
        return Arrays.stream(s.split(" ")).filter(w -> w.length() > 2 && !Set.of("upi", "neft", "imps", "rtgs", "pos", "ach", "ecom", "payment", "paid", "txn", "ref", "from", "the", "bank", "ltd", "pvt", "autopay", "debit", "credit").contains(w))
            .limit(3).collect(Collectors.joining(" "));
    }

    /** Category from the person's own earlier choice for the same merchant, otherwise from keywords. */
    public static String categorise(String note, String type, Map<String, String> learned) {
        String own = learned.get(merchant(note));
        if (own != null) return own;
        String n = note == null ? "" : note.toLowerCase(Locale.ROOT);
        for (var e : KEYWORDS.entrySet()) if (e.getKey().matcher(n).find()) {
            if (INCOME_CATEGORIES.contains(e.getValue()) == "income".equals(type)) return e.getValue();
        }
        return "Uncategorised";
    }

    private static String label(Txn t) { String m = merchant(t.note()); return m.isEmpty() ? (t.category() == null ? "" : t.category().toLowerCase(Locale.ROOT)) : m; }
    private static BigDecimal avg(Collection<BigDecimal> v) { return v.isEmpty() ? BigDecimal.ZERO : v.stream().reduce(BigDecimal.ZERO, BigDecimal::add).divide(BigDecimal.valueOf(v.size()), 2, RoundingMode.HALF_UP); }

    /** Charges to one merchant, at least three times, evenly spaced and of similar size. */
    public static List<Map<String, Object>> repeating(List<Txn> txns) {
        List<Map<String, Object>> out = new ArrayList<>();
        var groups = txns.stream().filter(t -> "expense".equals(t.type()) && !merchant(t.note()).isEmpty()).collect(Collectors.groupingBy(t -> merchant(t.note()), TreeMap::new, Collectors.toList()));
        for (var g : groups.entrySet()) {
            var l = g.getValue().stream().sorted(Comparator.comparing(Txn::date)).toList(); if (l.size() < 3) continue;
            List<Long> gaps = new ArrayList<>(); for (int i = 1; i < l.size(); i++) gaps.add(ChronoUnit.DAYS.between(l.get(i - 1).date(), l.get(i).date()));
            long mid = gaps.stream().sorted().toList().get(gaps.size() / 2);
            String cycle = mid >= 6 && mid <= 8 ? "weekly" : mid >= 26 && mid <= 35 ? "monthly" : mid >= 85 && mid <= 97 ? "quarterly" : mid >= 350 && mid <= 380 ? "yearly" : null;
            if (cycle == null || gaps.stream().anyMatch(x -> Math.abs(x - mid) > Math.max(2, mid / 6))) continue;
            BigDecimal mean = avg(l.stream().map(Txn::amount).toList());
            if (l.stream().anyMatch(t -> t.amount().subtract(mean).abs().compareTo(mean.multiply(new BigDecimal("0.15"))) > 0)) continue;
            Txn last = l.get(l.size() - 1);
            LocalDate next = switch (cycle) { case "weekly" -> last.date().plusWeeks(1); case "monthly" -> last.date().plusMonths(1); case "quarterly" -> last.date().plusMonths(3); default -> last.date().plusYears(1); };
            out.add(Map.of("name", g.getKey(), "cycle", cycle, "amount", last.amount(), "times", l.size(), "nextExpected", next.toString(), "category", String.valueOf(last.category())));
        }
        return out;
    }

    /** Same day, amount, direction and merchant more than once. */
    public static List<Map<String, Object>> duplicates(List<Txn> txns) {
        return txns.stream().filter(t -> !"transfer".equals(t.type()))
            .collect(Collectors.groupingBy(t -> t.date() + "|" + t.type() + "|" + t.amount().stripTrailingZeros().toPlainString() + "|" + label(t), LinkedHashMap::new, Collectors.toList()))
            .values().stream().filter(l -> l.size() > 1)
            .map(l -> Map.<String, Object>of("date", l.get(0).date().toString(), "amount", l.get(0).amount(), "name", label(l.get(0)), "ids", l.stream().map(Txn::id).toList())).toList();
    }

    private static Map<YearMonth, BigDecimal> byMonth(List<Txn> txns, String type) {
        Map<YearMonth, BigDecimal> m = new HashMap<>(); for (var t : txns) if (type.equals(t.type())) m.merge(YearMonth.from(t.date()), t.amount(), BigDecimal::add); return m;
    }
    /** The complete months before this one that have any entry, at most three. */
    static List<YearMonth> history(List<Txn> txns, LocalDate today) {
        Set<YearMonth> seen = txns.stream().map(t -> YearMonth.from(t.date())).collect(Collectors.toSet());
        List<YearMonth> out = new ArrayList<>(); for (int i = 1; i <= 3; i++) { YearMonth m = YearMonth.from(today).minusMonths(i); if (seen.contains(m)) out.add(m); } return out;
    }

    /** Average income and spending of recent complete months, and where this month is heading at its current pace. */
    public static Map<String, Object> forecast(List<Txn> txns, LocalDate today) {
        var months = history(txns, today); var in = byMonth(txns, "income"); var out = byMonth(txns, "expense");
        BigDecimal aIn = avg(months.stream().map(m -> in.getOrDefault(m, BigDecimal.ZERO)).toList()), aOut = avg(months.stream().map(m -> out.getOrDefault(m, BigDecimal.ZERO)).toList());
        BigDecimal spent = out.getOrDefault(YearMonth.from(today), BigDecimal.ZERO), earned = in.getOrDefault(YearMonth.from(today), BigDecimal.ZERO);
        int day = today.getDayOfMonth(), len = today.lengthOfMonth();
        BigDecimal projected = months.isEmpty() ? spent.multiply(BigDecimal.valueOf(len)).divide(BigDecimal.valueOf(day), 2, RoundingMode.HALF_UP)
            : spent.add(aOut.multiply(BigDecimal.valueOf(len - day)).divide(BigDecimal.valueOf(len), 2, RoundingMode.HALF_UP));
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("monthsUsed", months.size()); r.put("averageIncome", aIn); r.put("averageExpense", aOut); r.put("spentSoFar", spent); r.put("earnedSoFar", earned); r.put("projectedExpense", projected);
        r.put("savingsRatePercent", aIn.signum() == 0 ? null : aIn.subtract(aOut).multiply(BigDecimal.valueOf(100)).divide(aIn, 0, RoundingMode.HALF_UP));
        r.put("formula", months.isEmpty() ? "No earlier months yet: spending so far scaled to the whole month." : "Spent so far plus the average of " + months.size() + " earlier month(s) for the days left.");
        return r;
    }

    /** Categories where this month is already above the recent monthly average. */
    public static List<Map<String, Object>> rising(List<Txn> txns, LocalDate today) {
        var months = history(txns, today); if (months.isEmpty()) return List.of();
        Map<String, BigDecimal> now = new HashMap<>(), before = new HashMap<>();
        for (var t : txns) { if (!"expense".equals(t.type())) continue; YearMonth m = YearMonth.from(t.date());
            if (m.equals(YearMonth.from(today))) now.merge(t.category(), t.amount(), BigDecimal::add); else if (months.contains(m)) before.merge(t.category(), t.amount(), BigDecimal::add); }
        return now.entrySet().stream().map(e -> {
                BigDecimal usual = before.getOrDefault(e.getKey(), BigDecimal.ZERO).divide(BigDecimal.valueOf(months.size()), 2, RoundingMode.HALF_UP);
                return Map.<String, Object>of("category", e.getKey(), "now", e.getValue(), "usual", usual, "extra", e.getValue().subtract(usual));
            }).filter(m -> ((BigDecimal) m.get("usual")).signum() > 0 && ((BigDecimal) m.get("extra")).compareTo(((BigDecimal) m.get("usual")).multiply(new BigDecimal("0.10"))) > 0)
            .sorted((a, b) -> ((BigDecimal) b.get("extra")).compareTo((BigDecimal) a.get("extra"))).limit(5).toList();
    }

    /** A monthly budget per category: the average of recent months rounded up to the next 100. */
    public static Map<String, BigDecimal> suggestBudgets(List<Txn> txns, LocalDate today) {
        var months = history(txns, today); Map<String, BigDecimal> sum = new TreeMap<>();
        for (var t : txns) if ("expense".equals(t.type()) && months.contains(YearMonth.from(t.date())) && t.category() != null && !"Uncategorised".equals(t.category())) sum.merge(t.category(), t.amount(), BigDecimal::add);
        BigDecimal hundred = BigDecimal.valueOf(100);
        sum.replaceAll((k, v) -> v.divide(BigDecimal.valueOf(months.size()), 2, RoundingMode.HALF_UP).divide(hundred, 0, RoundingMode.CEILING).multiply(hundred));
        return sum;
    }

    /** Pays minimum payments plus an extra amount, rolling freed payments onto the next debt. */
    public static Map<String, Object> payoff(List<Debt> debts, BigDecimal extra, boolean highestRateFirst) {
        record Open(String name, BigDecimal[] bal, BigDecimal rate, BigDecimal pay) {}
        List<Open> open = new ArrayList<>(debts.stream().filter(d -> d.balance().signum() > 0).map(d -> new Open(d.name(), new BigDecimal[]{d.balance()}, d.annualRate(), d.payment())).toList());
        Comparator<Open> order = highestRateFirst ? Comparator.<Open, BigDecimal>comparing(Open::rate).reversed() : Comparator.comparing(o -> o.bal()[0]);
        open.sort(order);
        BigDecimal budget = open.stream().map(Open::pay).reduce(extra, BigDecimal::add), interest = BigDecimal.ZERO; int months = 0; List<String> cleared = new ArrayList<>();
        while (!open.isEmpty() && months < 600) {
            months++; BigDecimal left = budget;
            for (var o : open) { BigDecimal i = o.bal()[0].multiply(o.rate()).divide(BigDecimal.valueOf(1200), 2, RoundingMode.HALF_UP); interest = interest.add(i); o.bal()[0] = o.bal()[0].add(i); }
            for (var o : open) { BigDecimal p = o.pay().min(o.bal()[0]).min(left); o.bal()[0] = o.bal()[0].subtract(p); left = left.subtract(p); }
            for (var o : open) { BigDecimal p = left.min(o.bal()[0]); o.bal()[0] = o.bal()[0].subtract(p); left = left.subtract(p); }
            for (var it = open.iterator(); it.hasNext(); ) { var o = it.next(); if (o.bal()[0].signum() <= 0) { cleared.add(o.name()); it.remove(); } }
        }
        Map<String, Object> r = new LinkedHashMap<>(); r.put("months", months); r.put("totalInterest", interest); r.put("order", cleared); r.put("monthlyPayment", budget); r.put("finishes", open.isEmpty()); return r;
    }
}
