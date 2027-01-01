package jp.kotonoha.shoin;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.net.URL;
import java.util.function.BooleanSupplier;
import java.util.function.LongConsumer;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

import static java.nio.charset.StandardCharsets.UTF_8;

final class Library implements Closeable {
    static final Uri ORIGIN = Uri.parse("https://appassets.androidplatform.net");
    private static final Pattern RANGE = Pattern.compile("bytes=(\\d*)-(\\d*)", Pattern.CASE_INSENSITIVE);
    private static final String POLICY = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; "
        + "connect-src 'self' https://raw.githubusercontent.com; worker-src 'self' blob:; "
        + "style-src 'self' 'unsafe-inline'; media-src 'self' blob: https://raw.githubusercontent.com/wujikei/wujikei.github.io/; img-src 'self' data: blob: "
        + "https://cyberjapandata.gsi.go.jp https://raw.githubusercontent.com https://upload.wikimedia.org; "
        + "object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
    private final File folder;
    private final ZipFile apk;
    private final JSONObject state;
    private final Map<String, ZipFile> open = new HashMap<>();
    private final Map<String, JSONObject> catalog = new HashMap<>();
    private boolean closed;

    static boolean internal(Uri uri) {
        return "https".equals(uri.getScheme()) && ORIGIN.getAuthority().equals(uri.getAuthority());
    }

    Library(Context app) throws IOException, JSONException {
        folder = new File(app.getFilesDir(), "volumes");
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException();
        apk = new ZipFile(app.getApplicationInfo().sourceDir);
        state = new JSONObject(content("assets/shelf.json"));
        JSONArray packs = state.getJSONArray("packs");
        for (int i = 0; i < packs.length(); i++) {
            JSONObject pack = packs.getJSONObject(i);
            String key = pack.getString("key");
            catalog.put(key, pack);
            File file = volume(pack);
            if (file.length() == pack.getLong("bytes")) {
                try { open.put(key, new ZipFile(file)); } catch (IOException ignored) {}
            }
        }
    }

    private File volume(JSONObject pack) {
        return new File(folder, pack.optString("key") + "-" + pack.optString("sha256") + ".zip");
    }

    private File pending(JSONObject pack) {
        return new File(volume(pack).getPath() + ".download");
    }

    synchronized long received(String key) {
        JSONObject pack = catalog.get(key);
        return pack == null ? 0 : pending(pack).length();
    }

    private String content(String path) throws IOException {
        try (InputStream source = apk.getInputStream(apk.getEntry(path))) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            byte[] part = new byte[8192];
            int n;
            while ((n = source.read(part)) > 0) bytes.write(part, 0, n);
            return bytes.toString("UTF-8");
        }
    }

    synchronized JSONObject status() {
        try {
            for (Map.Entry<String, JSONObject> item : catalog.entrySet()) {
                item.getValue().put("ready", open.containsKey(item.getKey()));
                item.getValue().put("received", received(item.getKey()));
            }
            return state;
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String type(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "js": case "mjs": return "application/javascript";
            case "json": return "application/json";
            case "wasm": return "application/wasm";
            case "css": return "text/css";
            case "txt": return "text/plain";
            case "svg": return "image/svg+xml";
            case "jpg": case "jpeg": return "image/jpeg";
            case "png": return "image/png";
            case "webp": return "image/webp";
            case "avif": return "image/avif";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            case "flac": return "audio/flac";
            case "mp3": return "audio/mpeg";
            case "wav": return "audio/wav";
            default: return "application/octet-stream";
        }
    }

    static WebResourceResponse empty(int code, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", code, reason, new HashMap<>(),
            new ByteArrayInputStream(new byte[0]));
    }

    WebResourceResponse fetch(WebResourceRequest req) {
        Uri uri = req.getUrl();
        if (!internal(uri)) return req.isForMainFrame() ? empty(403, "Forbidden") : null;
        String path = uri.getPath();
        if (path == null || !path.startsWith("/") || path.contains("..") || path.contains("\\"))
            return empty(400, "Bad Request");
        String method = req.getMethod();
        if (!"GET".equals(method) && !"HEAD".equals(method)) return empty(405, "Method Not Allowed");
        if ("/".equals(path)) path = "/index.html";
        try {
            if ("/index.html".equals(path)) {
                String config = status().toString().replace("<", "\\u003c");
                byte[] data = content("assets/site/index.html").replace("__POCKET_EDITION__", config).getBytes(UTF_8);
                Map<String, String> headers = new HashMap<>();
                headers.put("Content-Security-Policy", POLICY);
                headers.put("Cross-Origin-Opener-Policy", "same-origin");
                headers.put("Cross-Origin-Embedder-Policy", "credentialless");
                headers.put("Cache-Control", "no-store");
                headers.put("Referrer-Policy", "no-referrer");
                return new WebResourceResponse("text/html", "UTF-8", 200, "OK", headers, new ByteArrayInputStream(data));
            }
            if (path.startsWith("/atlas/streets/2/") || path.startsWith("/atlas/streets/3/")
                || "/atlas/streets/index.json".equals(path)) {
                synchronized (this) {
                    if (!open.containsKey("streets")) path = "/centres" + path;
                }
            }
            ZipFile file = apk;
            ZipEntry entry = file.getEntry("assets/site" + path);
            if (entry == null) {
                synchronized (this) {
                    for (ZipFile pack : open.values()) {
                        entry = pack.getEntry(path.substring(1));
                        if (entry != null) { file = pack; break; }
                    }
                }
            }
            if (entry == null || entry.isDirectory()) return empty(404, "Not Found");
            long length = entry.getSize();
            String range = null;
            boolean webViewSlices = false;
            for (Map.Entry<String, String> header : req.getRequestHeaders().entrySet()) {
                if ("Range".equalsIgnoreCase(header.getKey())) {
                    range = header.getValue();
                    webViewSlices = true;
                } else if ("X-Shoin-Range".equalsIgnoreCase(header.getKey())) {
                    range = header.getValue();
                }
            }
            Map<String, String> headers = new HashMap<>();
            headers.put("Accept-Ranges", "bytes");
            headers.put("X-Content-Type-Options", "nosniff");
            if (path.endsWith(".js")) headers.put("Cross-Origin-Embedder-Policy", "credentialless");
            headers.put("Cache-Control", "no-store");
            long start = 0, end = length - 1;
            if (range != null) {
                Matcher bounds = RANGE.matcher(range);
                boolean valid = bounds.matches();
                try {
                    if (valid && bounds.group(1).isEmpty()) start = Math.max(0, length - Long.parseLong(bounds.group(2)));
                    else if (valid) {
                        start = Long.parseLong(bounds.group(1));
                        if (!bounds.group(2).isEmpty()) end = Math.min(end, Long.parseLong(bounds.group(2)));
                    }
                } catch (NumberFormatException e) { valid = false; }
                if (!valid || end < start) {
                    WebResourceResponse r = empty(416, "Range Not Satisfiable");
                    headers.put("Content-Range", "bytes */" + length);
                    r.setResponseHeaders(headers);
                    return r;
                }
                headers.put("Content-Range", "bytes " + start + "-" + end + "/" + length);
            }
            headers.put("Content-Length", Long.toString(end - start + 1));
            InputStream data = "HEAD".equals(method) ? new ByteArrayInputStream(new byte[0])
                : webViewSlices ? new Portion(file.getInputStream(entry), 0, end + 1)
                : new Portion(file.getInputStream(entry), start, end - start + 1);
            String mime = type(path);
            return new WebResourceResponse(mime, mime.startsWith("text/") ? "UTF-8" : null,
                range == null ? 200 : 206, range == null ? "OK" : "Partial Content", headers, data);
        } catch (IOException | IllegalStateException e) {
            return empty(500, "Read Error");
        }
    }

    // WebView does not stop reading at Content-Length for intercepted requests.
    private static final class Portion extends FilterInputStream {
        long left;
        Portion(InputStream in, long offset, long count) throws IOException {
            super(in);
            left = count;
            try {
                while (offset > 0) {
                    long moved = in.skip(offset);
                    if (moved == 0) {
                        if (in.read() == -1) throw new IOException("Unexpected end of file");
                        moved = 1;
                    }
                    offset -= moved;
                }
            } catch (IOException ex) { close(); throw ex; }
        }
        @Override public int read() throws IOException {
            if (left < 1) return -1;
            int b = in.read();
            if (b >= 0) left--;
            return b;
        }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (left < 1) return -1;
            int n = in.read(b, off, (int) Math.min(left, len));
            if (n > 0) left -= n;
            return n;
        }
        @Override public long skip(long n) throws IOException {
            long moved = in.skip(Math.min(left, n));
            left -= moved;
            return moved;
        }
        @Override public int available() throws IOException { return (int) Math.min(left, in.available()); }
    }

    String install(InputStream source, LongConsumer listener) throws IOException {
        long max = 0;
        for (JSONObject pack : catalog.values()) max = Math.max(max, pack.optLong("bytes"));
        MessageDigest digest = VolumeDownload.digest();
        File part = File.createTempFile("volume-", ".partial", folder);
        try {
            long count = 0, reported = 0;
            try (FileOutputStream out = new FileOutputStream(part)) {
                int size;
                byte[] bytes = new byte[256 * 1024];
                while ((size = source.read(bytes)) != -1) {
                    if (Thread.currentThread().isInterrupted()) throw new IOException("Cancelled");
                    count += size;
                    if (count > max) return "不是这一版的馆藏包，请选择原始 ZIP。";
                    out.write(bytes, 0, size);
                    digest.update(bytes, 0, size);
                    if (count - reported >= 8 * 1024 * 1024) {
                        listener.accept(count);
                        reported = count;
                    }
                }
                out.getFD().sync();
            }
            String hex = VolumeDownload.hex(digest);
            for (JSONObject pack : catalog.values()) {
                if (pack.optLong("bytes") == count && pack.optString("sha256").equals(hex))
                    return activate(pack, part);
            }
            return "校验不符。请选择同一版本的完整 ZIP，不用解压。";
        } finally { part.delete(); }
    }

    private synchronized String activate(JSONObject pack, File part) throws IOException {
        if (closed) throw new IOException();
        String key = pack.optString("key");
        if (open.containsKey(key)) return pack.optString("title") + " 已在本机。";
        File dest = volume(pack);
        Files.move(part.toPath(), dest.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        open.put(key, new ZipFile(dest));
        if (!part.equals(pending(pack))) pending(pack).delete();
        return "已装入「" + pack.optString("title") + "」。";
    }

    String download(String key, BooleanSupplier paused, LongConsumer progress) throws IOException {
        JSONObject pack = catalog.get(key);
        if (pack == null) throw new IOException();
        File part = pending(pack);
        long bytes = pack.optLong("bytes");
        if (bytes - part.length() > folder.getUsableSpace()) return "空间不足，请先腾出空间。";
        String sha = pack.optString("sha256");
        URL url = new URL(VolumeDownload.address(key, sha));
        if (!VolumeDownload.receive(url, part, bytes, sha, progress, paused)) return "已暂停。";
        return activate(pack, part);
    }

    synchronized void discard(String key) throws IOException {
        JSONObject pack = catalog.get(key);
        if (pack != null) Files.deleteIfExists(pending(pack).toPath());
    }

    synchronized void remove(String key) throws IOException {
        if (!open.containsKey(key)) return;
        Files.delete(volume(catalog.get(key)).toPath());
        open.remove(key).close();
    }

    @Override public synchronized void close() throws IOException {
        closed = true;
        for (ZipFile file : open.values()) file.close();
        apk.close();
    }
}
