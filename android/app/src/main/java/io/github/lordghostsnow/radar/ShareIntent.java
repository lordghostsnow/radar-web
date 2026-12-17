package io.github.lordghostsnow.radar;

import java.io.UnsupportedEncodingException;
import java.net.URLEncoder;

/**
 * Turns what Android's share sheet sends (EXTRA_SUBJECT / EXTRA_TEXT) into the
 * same address the web app's share target uses: ?title=&text=#share.
 * Kept free of Android classes so it can be unit-tested on the JVM.
 */
public final class ShareIntent {

    private ShareIntent() {}

    /** Returns null when nothing usable was shared. */
    public static String buildUrl(String baseUrl, String subject, String text) {
        String title = subject == null ? "" : subject.trim();
        String body = text == null ? "" : text.trim();
        if (title.isEmpty() && body.isEmpty()) return null;
        String base = baseUrl.endsWith("/") ? baseUrl : baseUrl + "/";
        StringBuilder q = new StringBuilder();
        if (!title.isEmpty()) q.append("title=").append(enc(title));
        if (!body.isEmpty()) {
            if (q.length() > 0) q.append('&');
            q.append("text=").append(enc(body));
        }
        return base + "?" + q + "#share";
    }

    private static String enc(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8").replace("+", "%20");
        } catch (UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }
}
