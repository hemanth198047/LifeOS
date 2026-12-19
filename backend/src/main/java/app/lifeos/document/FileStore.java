package app.lifeos.document;

import java.io.IOException;
import java.nio.file.*;
import java.security.*;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Stores uploaded files as AES-256-GCM encrypted blobs under server-generated UUID names. The original filename never touches the file system. */
@Component
public class FileStore {
    private final Path dir; private final SecretKeySpec key;
    public FileStore(@Value("${lifeos.storage.dir:./data/files}") String dir, @Value("${lifeos.storage.key:}") String fileKey, @Value("${lifeos.jwt-secret:}") String jwtSecret) throws Exception {
        this.dir = Path.of(dir).toAbsolutePath().normalize(); Files.createDirectories(this.dir);
        String material = !fileKey.isBlank() ? fileKey : "lifeos-files:" + jwtSecret;   // derived from the JWT secret when no dedicated key is set
        if (material.length() < 24) throw new IllegalStateException("Set JWT_SECRET (or LIFEOS_FILE_KEY) to a long random value before storing files");
        this.key = new SecretKeySpec(MessageDigest.getInstance("SHA-256").digest(material.getBytes(java.nio.charset.StandardCharsets.UTF_8)), "AES");
    }
    public String save(UUID name, byte[] data) throws Exception {
        byte[] iv = new byte[12]; new SecureRandom().nextBytes(iv);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
        byte[] enc = c.doFinal(data); byte[] out = new byte[12 + enc.length]; System.arraycopy(iv, 0, out, 0, 12); System.arraycopy(enc, 0, out, 12, enc.length);
        Files.write(path(name), out, StandardOpenOption.CREATE_NEW);
        return java.util.HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
    }
    public byte[] load(UUID name) throws Exception {
        byte[] in = Files.readAllBytes(path(name)); Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, in, 0, 12));
        return c.doFinal(in, 12, in.length - 12);
    }
    public void delete(UUID name) { try { Files.deleteIfExists(path(name)); } catch (IOException ignored) { } }
    private Path path(UUID name) { Path p = dir.resolve(name.toString()).normalize(); if (!p.startsWith(dir)) throw new IllegalArgumentException("bad path"); return p; }
}
