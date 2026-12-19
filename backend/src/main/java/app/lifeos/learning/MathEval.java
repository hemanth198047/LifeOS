package app.lifeos.learning;

import java.math.BigDecimal;
import java.math.BigInteger;

/**
 * ALIVE A5: exact, deterministic arithmetic. Models are never trusted for numbers: any answer to a calculation is checked here.
 * Supports + - * / ^ (small integer exponents), parentheses, unary minus, integers, decimals and fractions as exact rationals.
 */
public final class MathEval {
    private MathEval() {}

    public record Frac(BigInteger n, BigInteger d) {
        static Frac of(BigInteger n, BigInteger d) {
            if (d.signum() == 0) throw new ArithmeticException("Division by zero");
            if (d.signum() < 0) { n = n.negate(); d = d.negate(); }
            BigInteger g = n.gcd(d); if (g.signum() != 0 && !g.equals(BigInteger.ONE)) { n = n.divide(g); d = d.divide(g); }
            return new Frac(n, d);
        }
        public static Frac of(long n, long d) { return of(BigInteger.valueOf(n), BigInteger.valueOf(d)); }
        Frac add(Frac o) { return of(n.multiply(o.d).add(o.n.multiply(d)), d.multiply(o.d)); }
        Frac sub(Frac o) { return add(new Frac(o.n.negate(), o.d)); }
        Frac mul(Frac o) { return of(n.multiply(o.n), d.multiply(o.d)); }
        Frac div(Frac o) { return of(n.multiply(o.d), d.multiply(o.n)); }
        Frac pow(int e) { if (e >= 0) return of(n.pow(e), d.pow(e)); return of(d.pow(-e), n.pow(-e)); }
        public String text() { return d.equals(BigInteger.ONE) ? n.toString() : n + "/" + d; }
        public double value() { return new BigDecimal(n).divide(new BigDecimal(d), 12, java.math.RoundingMode.HALF_EVEN).doubleValue(); }
    }

    public static Frac eval(String expr) {
        if (expr == null) throw new IllegalArgumentException("Empty expression");
        if (expr.matches("(?s).*[0-9.]\\s+[0-9.].*")) throw new IllegalArgumentException("Two numbers need an operator between them");
        String s = expr.replace('×', '*').replace('÷', '/').replace('−', '-').replace(" ", "");
        if (s.isEmpty() || s.length() > 200) throw new IllegalArgumentException("Expression must be 1 to 200 characters");
        P p = new P(s); Frac r = p.expr(); if (p.i != s.length()) throw new IllegalArgumentException("Unexpected '" + s.charAt(p.i) + "'");
        if (r.n.bitLength() > 4000 || r.d.bitLength() > 4000) throw new ArithmeticException("Number too large");
        return r;
    }

    /** True when the claimed answer equals the exact value of the expression. */
    public static boolean matches(String expr, String claimed) { return eval(expr).equals(eval(claimed)); }

    private static final class P {
        final String s; int i;
        P(String s) { this.s = s; }
        Frac expr() { Frac v = term(); while (i < s.length() && (s.charAt(i) == '+' || s.charAt(i) == '-')) { char c = s.charAt(i++); Frac r = term(); v = c == '+' ? v.add(r) : v.sub(r); } return v; }
        Frac term() { Frac v = unary(); while (i < s.length() && (s.charAt(i) == '*' || s.charAt(i) == '/')) { char c = s.charAt(i++); Frac r = unary(); v = c == '*' ? v.mul(r) : v.div(r); } return v; }
        Frac unary() { if (i < s.length() && s.charAt(i) == '-') { i++; Frac v = unary(); return new Frac(v.n.negate(), v.d); } if (i < s.length() && s.charAt(i) == '+') { i++; return unary(); } return power(); }
        Frac power() {
            Frac b = atom();
            if (i < s.length() && s.charAt(i) == '^') { i++; Frac e = unary(); if (!e.d.equals(BigInteger.ONE) || e.n.abs().compareTo(BigInteger.valueOf(64)) > 0) throw new IllegalArgumentException("Exponent must be a whole number from -64 to 64"); if (b.n.signum() == 0 && e.n.signum() < 0) throw new ArithmeticException("Division by zero"); return b.pow(e.n.intValue()); }
            return b;
        }
        Frac atom() {
            if (i >= s.length()) throw new IllegalArgumentException("Expression ended too soon");
            char c = s.charAt(i);
            if (c == '(') { i++; Frac v = expr(); if (i >= s.length() || s.charAt(i) != ')') throw new IllegalArgumentException("Missing )"); i++; return v; }
            int st = i; while (i < s.length() && (Character.isDigit(s.charAt(i)) || s.charAt(i) == '.')) i++;
            if (st == i) throw new IllegalArgumentException("Unexpected '" + c + "'");
            String num = s.substring(st, i); if (num.length() > 40) throw new IllegalArgumentException("Number too long");
            try { BigDecimal bd = new BigDecimal(num); BigInteger unscaled = bd.unscaledValue(); int sc = bd.scale(); return sc >= 0 ? Frac.of(unscaled, BigInteger.TEN.pow(sc)) : Frac.of(unscaled.multiply(BigInteger.TEN.pow(-sc)), BigInteger.ONE); }
            catch (NumberFormatException e) { throw new IllegalArgumentException("Bad number '" + num + "'"); }
        }
    }
}
