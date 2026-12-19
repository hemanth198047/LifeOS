package app.lifeos.note;

/** Shared HTML sanitiser entry point for any module that stores note-like HTML. */
public final class NoteHtml {
    private NoteHtml() {}
    public static String clean(String html) { return NoteController.clean(html); }
}
