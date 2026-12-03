package com.maple.bzonline;

import java.io.IOException;
import java.net.URI;

/** Immutable origin supplied by the APK build, shared by WebView and updater. */
final class ServerEndpoint {
    final String origin;
    private final URI address;
    ServerEndpoint(String value) throws IOException {
        try {
            address = new URI(value);
            if (!"https".equals(address.getScheme()) || address.getHost() == null
                    || address.getUserInfo() != null || address.getRawQuery() != null
                    || address.getRawFragment() != null || !"".equals(address.getRawPath())
                    || address.getPort() == 0 || address.getPort() > 65535
                    || !value.equals(address.toASCIIString())) throw new IllegalArgumentException();
            origin = value;
        } catch (Exception error) { throw new IOException("尚未配置有效的 HTTPS 游戏服务地址", error); }
    }
    private static int port(URI uri) { return uri.getPort() < 0 ? 443 : uri.getPort(); }
    boolean allows(String value) {
        try {
            URI other = new URI(value);
            return "https".equals(other.getScheme()) && address.getHost().equalsIgnoreCase(other.getHost())
                && other.getUserInfo() == null && port(address) == port(other);
        } catch (Exception ignored) { return false; }
    }
    String contentPolicy() {
        return "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; "
            + "style-src 'self' 'unsafe-inline'; connect-src 'self' " + origin.replaceFirst("^https:", "wss:")
            + "; object-src 'none'; base-uri 'self'";
    }
}
