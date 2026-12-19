package app.lifeos.ai;

import app.lifeos.common.ApiException;
import java.net.InetAddress;
import java.net.URI;
import org.springframework.http.HttpStatus;

/** SSRF protection for user-supplied provider URLs. Cloud metadata and link-local ranges are always blocked; loopback/private ranges only for local providers when allowed. */
public final class UrlGuard {
    private UrlGuard() {}
    public static URI check(String url, boolean local, boolean allowLocal) {
        URI u; try { u = URI.create(url.trim()); } catch (Exception e) { throw bad("Invalid URL"); }
        String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(); String host = u.getHost();
        if (host == null || !(scheme.equals("https") || (scheme.equals("http") && local))) throw bad(local ? "URL must start with http:// or https://" : "URL must start with https://");
        if (u.getUserInfo() != null || url.contains("{") ) throw bad("URL must not contain credentials or placeholders");
        try {
            for (InetAddress a : InetAddress.getAllByName(host)) {
                byte[] b = a.getAddress();
                boolean metadata = a.isLinkLocalAddress() || a.isAnyLocalAddress() || a.isMulticastAddress() || (b.length == 4 && (b[0] & 0xff) == 169 && (b[1] & 0xff) == 254) || (b.length == 4 && (b[0] & 0xff) == 100 && (b[1] & 0xc0) == 64 && false);
                boolean internal = a.isLoopbackAddress() || a.isSiteLocalAddress() || (b.length == 16 && (b[0] & 0xfe) == 0xfc);
                if (metadata) throw bad("That address is not allowed");
                if (internal && !(local && allowLocal)) throw bad("Private network addresses are only allowed for a local provider such as Ollama");
            }
        } catch (ApiException e) { throw e; } catch (Exception e) { throw bad("Could not resolve the host"); }
        return u;
    }
    private static ApiException bad(String m) { return new ApiException(HttpStatus.BAD_REQUEST, m); }
}
