package jp.kotonoha.shoin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.function.BooleanSupplier;
import java.util.function.LongConsumer;

final class VolumeDownload {
    private static final String STORE = "https://github.com/wujikei/kotonoha-shoin/releases/download/media-v1/";

    static MessageDigest digest() {
        try { return MessageDigest.getInstance("SHA-256"); }
        catch (NoSuchAlgorithmException impossible) { throw new AssertionError(impossible); }
    }

    static String hex(MessageDigest hash) {
        StringBuilder hex = new StringBuilder();
        for (byte b : hash.digest()) hex.append(String.format("%02x", b));
        return hex.toString();
    }

    static String address(String key, String sha) {
        return STORE + "pocket-" + key + "-" + sha.substring(0, 20) + ".zip";
    }

    static synchronized boolean receive(URL url, File part, long length, String expected,
                                        LongConsumer progress, BooleanSupplier paused) throws IOException {
        if (part.length() > length) Files.delete(part.toPath());
        long start = part.length();
        if (start < length && !paused.getAsBoolean()) {
            HttpURLConnection link = (HttpURLConnection) url.openConnection();
            link.setConnectTimeout(15000);
            link.setReadTimeout(20000);
            link.setRequestProperty("Accept-Encoding", "identity");
            if (start > 0) link.setRequestProperty("Range", "bytes=" + start + "-");
            try {
                int status = link.getResponseCode();
                if (status == 200) start = 0;
                else if (status != 206 || !("bytes " + start + "-" + (length - 1) + "/" + length)
                        .equals(link.getHeaderField("Content-Range"))) throw new IOException("Range mismatch");
                long bytes = link.getContentLengthLong();
                if (bytes >= 0 && bytes != length - start) throw new IOException("Wrong length");
                if (paused.getAsBoolean()) return false;
                try (InputStream in = link.getInputStream();
                     FileOutputStream out = new FileOutputStream(part, start > 0)) {
                    byte[] buffer = new byte[128 * 1024];
                    long reported = start;
                    progress.accept(start);
                    while (start < length) {
                        if (paused.getAsBoolean()) return false;
                        int n = in.read(buffer);
                        if (n < 0 || n > length - start) throw new IOException("Incomplete volume");
                        out.write(buffer, 0, n);
                        start += n;
                        if (start - reported >= 2 * 1024 * 1024) {
                            progress.accept(start);
                            reported = start;
                        }
                    }
                    out.getFD().sync();
                }
            } finally {
                link.disconnect();
            }
        }
        if (paused.getAsBoolean()) return false;
        // Hash the entire file, including any prefix left by a previous app session.
        progress.accept(length);
        MessageDigest hash = digest();
        try (FileInputStream in = new FileInputStream(part)) {
            byte[] buffer = new byte[256 * 1024];
            int n;
            while ((n = in.read(buffer)) != -1) {
                if (paused.getAsBoolean()) return false;
                hash.update(buffer, 0, n);
            }
        }
        if (!hex(hash).equals(expected)) {
            Files.delete(part.toPath());
            throw new IOException("Checksum mismatch");
        }
        return true;
    }
}
