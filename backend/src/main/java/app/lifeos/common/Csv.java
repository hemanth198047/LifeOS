package app.lifeos.common;

import java.util.*;

/** Small RFC-4180 reader/writer. Output cells that start with = + - @ are prefixed with a quote so spreadsheets never run them as formulas. */
public final class Csv {
    private Csv() {}
    public static String cell(Object v) {
        String s = v == null ? "" : v.toString();
        if (!s.isEmpty() && "=+-@\t\r".indexOf(s.charAt(0)) >= 0 && !s.matches("-?\\d+(\\.\\d+)?")) s = "'" + s;
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }
    public static List<List<String>> parse(String in) {
        List<List<String>> rows = new ArrayList<>(); List<String> row = new ArrayList<>(); StringBuilder f = new StringBuilder(); boolean q = false;
        if (in.startsWith("\uFEFF")) in = in.substring(1);
        for (int i = 0; i < in.length(); i++) {
            char c = in.charAt(i);
            if (q) { if (c == '"') { if (i + 1 < in.length() && in.charAt(i + 1) == '"') { f.append('"'); i++; } else q = false; } else f.append(c); }
            else if (c == '"') q = true;
            else if (c == ',') { row.add(f.toString()); f.setLength(0); }
            else if (c == '\n' || c == '\r') { if (c == '\r' && i + 1 < in.length() && in.charAt(i + 1) == '\n') i++; row.add(f.toString()); f.setLength(0); if (row.size() > 1 || !row.get(0).isEmpty()) rows.add(row); row = new ArrayList<>(); }
            else f.append(c);
        }
        if (f.length() > 0 || !row.isEmpty()) { row.add(f.toString()); rows.add(row); }
        return rows;
    }
}
