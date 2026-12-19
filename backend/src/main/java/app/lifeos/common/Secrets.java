package app.lifeos.common;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Encrypts small secrets (provider API keys) with AES-256-GCM. The key comes from LIFEOS_FILE_KEY or is derived from JWT_SECRET. */
@Component
public class Secrets {
    private final SecretKeySpec key; private final SecureRandom rnd = new SecureRandom();
    public Secrets(@Value("${lifeos.storage.key:}") String fileKey, @Value("${lifeos.jwt-secret:}") String jwt) throws Exception {
        String m = !fileKey.isBlank() ? fileKey : "lifeos-secrets:" + jwt;
        if (m.length() < 24) throw new IllegalStateException("Set JWT_SECRET (or LIFEOS_FILE_KEY) to a long random value");
        key = new SecretKeySpec(MessageDigest.getInstance("SHA-256").digest(("secrets:" + m).getBytes(StandardCharsets.UTF_8)), "AES");
    }
    public String encrypt(String plain) {
        try { byte[] iv = new byte[12]; rnd.nextBytes(iv); Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
            byte[] enc = c.doFinal(plain.getBytes(StandardCharsets.UTF_8)); byte[] out = new byte[12 + enc.length]; System.arraycopy(iv, 0, out, 0, 12); System.arraycopy(enc, 0, out, 12, enc.length); return Base64.getEncoder().encodeToString(out); }
        catch (Exception e) { throw new IllegalStateException("encryption failed"); }
    }
    public String decrypt(String b64) {
        try { byte[] in = Base64.getDecoder().decode(b64); Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, in, 0, 12)); return new String(c.doFinal(in, 12, in.length - 12), StandardCharsets.UTF_8); }
        catch (Exception e) { throw new IllegalStateException("The stored key can no longer be decrypted (did JWT_SECRET or LIFEOS_FILE_KEY change?). Re-enter it."); }
    }
}
