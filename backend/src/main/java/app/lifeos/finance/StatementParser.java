package app.lifeos.finance;

import app.lifeos.common.Csv;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.util.*;
import java.util.regex.Pattern;

/** Reads a bank statement saved as CSV (or tab or semicolon separated). Finds the header row, then date, description and money columns. */
public final class StatementParser {
    private StatementParser() {}
    public record Row(LocalDate date, String type, BigDecimal amount, String note) {}
    public record Parsed(List<Row> rows, List<String> errors) {}

    private static final List<String> DATE = List.of("date", "txn date", "transaction date", "tran date", "value date", "value dt", "posting date");
    private static final List<String> NOTE = List.of("narration", "description", "transaction details", "particulars", "remarks", "transaction remarks", "details", "note", "payee");
    private static final List<String> DEBIT = List.of("debit", "withdrawal", "withdrawal amt", "withdrawals", "debit amount", "withdrawal amount", "paid out", "dr");
    private static final List<String> CREDIT = List.of("credit", "deposit", "deposit amt", "deposits", "credit amount", "deposit amount", "paid in", "cr");
    private static final List<String> AMOUNT = List.of("amount", "transaction amount", "amt");
    private static final List<String> DIRECTION = List.of("type", "dr/cr", "cr/dr", "debit/credit");
    private static final Pattern NUMERIC_DATE = Pattern.compile("^(\\d{1,2})[/.\\-](\\d{1,2})[/.\\-](\\d{2}|\\d{4})$");

    public static Parsed parse(String text) {
        List<List<String>> rows = Csv.parse(delimited(text));
        int head = -1; Map<String, Integer> col = Map.of();
        for (int i = 0; i < Math.min(rows.size(), 40) && head < 0; i++) {
            Map<String, Integer> c = columns(rows.get(i));
            if (c.containsKey("date") && (c.containsKey("amount") || c.containsKey("debit") || c.containsKey("credit"))) { head = i; col = c; }
        }
        if (head < 0) throw new IllegalArgumentException("Could not find a header row with a date and an amount, debit or credit column");
        List<List<String>> body = rows.subList(head + 1, Math.min(rows.size(), head + 10001));
        boolean monthFirst = monthFirst(body, col.get("date"));
        List<Row> out = new ArrayList<>(); List<String> errors = new ArrayList<>(); int line = head + 1;
        for (var r : body) {
            line++;
            String d = cell(r, col.get("date")); if (d.isBlank() || d.startsWith("*")) continue;   // blank and footer lines
            LocalDate date = date(d, monthFirst);
            if (date == null) { if (errors.size() < 20 && d.chars().anyMatch(Character::isDigit)) errors.add("line " + line + ": unreadable date " + d); continue; }
            BigDecimal debit = money(cell(r, col.get("debit"))), credit = money(cell(r, col.get("credit"))), amount = money(cell(r, col.get("amount")));
            String type;
            if (debit != null && debit.signum() != 0) { type = "expense"; amount = debit; }
            else if (credit != null && credit.signum() != 0) { type = "income"; amount = credit; }
            else if (amount != null && amount.signum() != 0) {
                String dir = (cell(r, col.get("direction")) + " " + cell(r, col.get("amount"))).toLowerCase(Locale.ROOT);
                if (dir.matches(".*(?<![a-z])(cr|credit|income|deposit)\\b.*")) type = "income";
                else if (dir.matches(".*(?<![a-z])(dr|debit|expense|withdrawal)\\b.*")) type = "expense";
                else type = amount.signum() < 0 ? "expense" : "income";
            } else { if (errors.size() < 20) errors.add("line " + line + ": no amount"); continue; }
            out.add(new Row(date, type, amount.abs(), cell(r, col.get("note")).replaceAll("\\s+", " ").trim()));
        }
        return new Parsed(out, errors);
    }

    /** Turns tab or semicolon separated text into CSV. */
    private static String delimited(String t) {
        String start = t.substring(0, Math.min(t.length(), 4000));
        long commas = start.chars().filter(c -> c == ',').count(), tabs = start.chars().filter(c -> c == '\t').count(), semis = start.chars().filter(c -> c == ';').count();
        char d = tabs > commas && tabs >= semis ? '\t' : semis > commas ? ';' : ',';
        if (d == ',') return t;
        StringBuilder sb = new StringBuilder();
        for (String line : t.split("\r?\n")) sb.append(String.join(",", Arrays.stream(line.split(Pattern.quote(String.valueOf(d)), -1)).map(c -> "\"" + c.replace("\"", "") + "\"").toList())).append('\n');
        return sb.toString();
    }

    private static Map<String, Integer> columns(List<String> header) {
        Map<String, Integer> c = new HashMap<>();
        for (int i = 0; i < header.size(); i++) {
            String h = header.get(i).toLowerCase(Locale.ROOT).replaceAll("\\(.*?\\)", " ").replaceAll("[^a-z/ ]", " ").replaceAll("\\s+", " ").trim();
            for (var e : Map.of("date", DATE, "note", NOTE, "debit", DEBIT, "credit", CREDIT, "amount", AMOUNT, "direction", DIRECTION).entrySet())
                if (e.getValue().contains(h)) c.putIfAbsent(e.getKey(), i);
        }
        return c;
    }
    private static String cell(List<String> r, Integer i) { return i == null || i >= r.size() ? "" : r.get(i).trim(); }

    static BigDecimal money(String s) {
        String n = s.replaceAll("(?i)(inr|rs\\.?|cr\\.?|dr\\.?)", "").replaceAll("[₹$€£,\\s]", "");
        if (n.startsWith("(") && n.endsWith(")")) n = "-" + n.substring(1, n.length() - 1);
        if (!n.matches("[+-]?\\d+(\\.\\d+)?")) return null;
        return new BigDecimal(n).setScale(2, java.math.RoundingMode.HALF_UP);
    }
    /** Day first unless some row can only be read month first. */
    private static boolean monthFirst(List<List<String>> rows, int col) {
        for (var r : rows) { var m = NUMERIC_DATE.matcher(cell(r, col).split(" ")[0]); if (m.matches()) { if (Integer.parseInt(m.group(1)) > 12) return false; if (Integer.parseInt(m.group(2)) > 12) return true; } }
        return false;
    }
    static LocalDate date(String s, boolean monthFirst) {
        String v = s.trim().replaceAll("[ T]\\d{1,2}:\\d{2}.*$", "");
        try {
            if (v.matches("\\d{4}-\\d{2}-\\d{2}")) return LocalDate.parse(v);
            var m = NUMERIC_DATE.matcher(v);
            if (m.matches()) {
                int a = Integer.parseInt(m.group(1)), b = Integer.parseInt(m.group(2)), y = Integer.parseInt(m.group(3)); if (y < 100) y += 2000;
                return LocalDate.of(y, monthFirst ? a : b, monthFirst ? b : a);
            }
            for (String p : List.of("d MMM yyyy", "d-MMM-yyyy", "d MMM yy", "d-MMM-yy", "MMM d, yyyy")) {
                try { return LocalDate.parse(v, new DateTimeFormatterBuilder().parseCaseInsensitive().appendPattern(p).toFormatter(Locale.ENGLISH)); } catch (java.time.format.DateTimeParseException ignored) { /* try the next */ }
            }
            return null;
        } catch (java.time.DateTimeException e) { return null; }
    }
}
