package app.lifeos.health;

import java.util.*;

/** A small exercise list written for Livoriyo (no third-party text or pictures). General descriptions, not coaching for injuries or conditions. */
public final class ExerciseLibrary {
    private ExerciseLibrary() {}
    /** area = main body part; equipment none|dumbbell|band|chair; lowImpact = no jumping. */
    public record Exercise(String name, String type, String area, String equipment, boolean lowImpact, String how) {}
    private static Exercise e(String n, String t, String a, String q, boolean low, String how) { return new Exercise(n, t, a, q, low, how); }
    public static final List<Exercise> ALL = List.of(
        e("March on the spot", "warmup", "full body", "none", true, "Stand tall and lift your knees in turn, swinging your arms."),
        e("Arm circles", "warmup", "shoulders", "none", true, "Make small circles with straight arms, then larger ones, both directions."),
        e("Hip circles", "warmup", "hips", "none", true, "Hands on hips, draw slow circles with your hips each way."),
        e("Bodyweight squat", "strength", "legs", "none", true, "Feet shoulder width, sit back and down as far as is comfortable, then stand."),
        e("Sit to stand", "strength", "legs", "chair", true, "From a sturdy chair, stand up fully and sit down slowly. Use hands if needed."),
        e("Reverse lunge", "strength", "legs", "none", true, "Step back, lower both knees, push through the front foot to return."),
        e("Glute bridge", "strength", "hips", "none", true, "Lie on your back, knees bent, lift your hips and lower slowly."),
        e("Calf raise", "strength", "legs", "none", true, "Rise onto your toes and lower with control. Hold a wall for balance."),
        e("Wall push-up", "strength", "chest", "none", true, "Hands on a wall, keep your body straight, bend elbows and press away."),
        e("Push-up", "strength", "chest", "none", true, "Hands under shoulders, body in a line; lower your chest and press up. Knees down is fine."),
        e("Chair dip", "strength", "arms", "chair", true, "Hands on the front edge of a stable chair, bend elbows a little and press up."),
        e("Dumbbell row", "strength", "back", "dumbbell", true, "Hinge forward with a flat back and pull the weight towards your hip."),
        e("Dumbbell press", "strength", "shoulders", "dumbbell", true, "Press the weights from shoulder height to overhead without arching your back."),
        e("Goblet squat", "strength", "legs", "dumbbell", true, "Hold one weight at your chest and squat."),
        e("Dumbbell deadlift", "strength", "back", "dumbbell", true, "Push your hips back with a flat back, then stand by driving hips forward."),
        e("Biceps curl", "strength", "arms", "dumbbell", true, "Elbows by your sides, curl the weights and lower slowly."),
        e("Band pull-apart", "strength", "back", "band", true, "Hold a band in front with straight arms and pull it apart."),
        e("Band row", "strength", "back", "band", true, "Anchor the band and pull your elbows back past your sides."),
        e("Plank", "core", "core", "none", true, "On forearms and toes or knees, keep a straight line and keep breathing."),
        e("Dead bug", "core", "core", "none", true, "On your back, lower the opposite arm and leg while your lower back stays down."),
        e("Bird dog", "core", "core", "none", true, "On hands and knees, reach the opposite arm and leg, hold, switch."),
        e("Brisk walk", "cardio", "full body", "none", true, "Walk fast enough that talking takes a little effort."),
        e("Step-ups", "cardio", "legs", "none", true, "Step up and down on a low, stable step."),
        e("Jumping jacks", "cardio", "full body", "none", false, "Jump feet apart while raising your arms, then back."),
        e("High knees", "cardio", "full body", "none", false, "Run on the spot lifting your knees to hip height."),
        e("Heel-to-toe walk", "balance", "legs", "none", true, "Walk a straight line placing heel against toe. Stay near a wall."),
        e("Single-leg stand", "balance", "legs", "none", true, "Stand on one leg beside a support, then switch."),
        e("Cat and cow", "mobility", "back", "none", true, "On hands and knees, slowly round and then arch your back."),
        e("Chest doorway stretch", "stretch", "chest", "none", true, "Forearm on a door frame, turn gently away and hold."),
        e("Hamstring stretch", "stretch", "legs", "none", true, "One heel forward, hinge at the hips until you feel a gentle pull."),
        e("Hip flexor stretch", "stretch", "hips", "none", true, "Half kneel and shift forward gently."),
        e("Neck side stretch", "stretch", "neck", "none", true, "Tip your ear towards your shoulder without forcing."),
        e("Child's pose", "stretch", "back", "none", true, "Sit back on your heels and reach your arms forward."));

    /** A plain rule-based session: warm up, main moves in rotation, cool down. {@code avoid} drops an area the person wants to rest. */
    public static List<Exercise> session(int minutes, Set<String> equipment, boolean lowImpact, String avoid, int seed) {
        var ok = ALL.stream().filter(x -> x.equipment().equals("none") || equipment.contains(x.equipment())).filter(x -> !lowImpact || x.lowImpact()).filter(x -> avoid == null || !x.area().equalsIgnoreCase(avoid)).toList();
        List<Exercise> out = new ArrayList<>(pick(ok, "warmup", 2, seed));
        int main = Math.max(3, Math.min(10, (minutes - 6) / 3));
        var strength = pick(ok, "strength", main, seed); var other = new ArrayList<>(pick(ok, "core", 2, seed)); other.addAll(pick(ok, "cardio", 2, seed));
        for (int i = 0; out.size() < main + 2 && (i < strength.size() || i < other.size()); i++) { if (i < strength.size()) out.add(strength.get(i)); if (i < other.size() && out.size() < main + 2) out.add(other.get(i)); }
        out.addAll(pick(ok, "stretch", 2, seed));
        return out;
    }
    /** A short, slow session for people who want support nearby: mobility, seated strength, balance and stretches. */
    public static List<Exercise> gentle(String avoid, int seed) {
        var ok = ALL.stream().filter(x -> x.lowImpact() && (x.equipment().equals("none") || x.equipment().equals("chair")) && !Set.of("Push-up", "Chair dip", "Reverse lunge", "Plank").contains(x.name())).filter(x -> avoid == null || !x.area().equalsIgnoreCase(avoid)).toList();
        List<Exercise> out = new ArrayList<>(pick(ok, "warmup", 2, seed)); out.addAll(pick(ok, "strength", 2, seed)); out.addAll(pick(ok, "balance", 2, seed)); out.addAll(pick(ok, "mobility", 1, seed)); out.addAll(pick(ok, "stretch", 2, seed));
        return out;
    }
    private static List<Exercise> pick(List<Exercise> from, String type, int n, int seed) {
        var l = new ArrayList<>(from.stream().filter(x -> x.type().equals(type)).toList()); if (l.isEmpty()) return l;
        Collections.rotate(l, seed % l.size()); return l.subList(0, Math.min(n, l.size()));
    }
}
