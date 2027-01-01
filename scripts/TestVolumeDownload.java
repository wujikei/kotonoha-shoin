package jp.kotonoha.shoin;

import com.sun.net.httpserver.HttpServer;
import java.io.File;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URL;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Random;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

public final class TestVolumeDownload {
    public static void main(String[] args) throws Exception {
        byte[] contents = new byte[5_000_013];
        new Random(7).nextBytes(contents);
        MessageDigest digest = VolumeDownload.digest();
        digest.update(contents);
        String expected = VolumeDownload.hex(digest);
        AtomicReference<String> lastRange = new AtomicReference<>();
        HttpServer http = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        http.createContext("/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String range = exchange.getRequestHeaders().getFirst("Range");
            lastRange.set(range);
            int start = range == null || path.equals("/restart")
                ? 0 : Integer.parseInt(range.substring(6, range.length() - 1));
            if (start > 0) {
                int offset = path.equals("/invalid") ? 0 : start;
                exchange.getResponseHeaders().set("Content-Range",
                    "bytes " + offset + "-" + (contents.length - 1) + "/" + contents.length);
            }
            try {
                exchange.sendResponseHeaders(start > 0 ? 206 : 200, contents.length - start);
                exchange.getResponseBody().write(contents, start, contents.length - start);
            } finally {
                exchange.close();
            }
        });
        http.start();
        String base = "http://127.0.0.1:" + http.getAddress().getPort();
        File part = File.createTempFile("shelf-test-", ".part");
        try {
            AtomicBoolean pause = new AtomicBoolean();
            URL url = new URL(base);
            boolean finished = VolumeDownload.receive(url, part, contents.length, expected,
                n -> pause.set(n >= 2_000_000), pause::get);
            require(!finished && part.length() > 0 && part.length() < contents.length);
            long first = part.length();
            require(VolumeDownload.receive(url, part, contents.length, expected, n -> {}, () -> false));
            require(lastRange.get().equals("bytes=" + first + "-"));
            require(Arrays.equals(contents, Files.readAllBytes(part.toPath())));

            Files.write(part.toPath(), new byte[12000]);
            try {
                VolumeDownload.receive(new URL(base + "/invalid"), part, contents.length, expected, n -> {}, () -> false);
                throw new AssertionError("Accepted incorrect Content-Range");
            } catch (IOException error) {
                require(part.length() == 12000);
            }
            require(VolumeDownload.receive(new URL(base + "/restart"), part, contents.length, expected, n -> {}, () -> false));
            require(Arrays.equals(contents, Files.readAllBytes(part.toPath())));

            Files.write(part.toPath(), new byte[12000]);
            try {
                VolumeDownload.receive(url, part, contents.length, expected, n -> {}, () -> false);
                throw new AssertionError("Accepted corrupt partial data");
            } catch (IOException error) {
                require(!part.exists());
            }
        } finally {
            http.stop(0);
            Files.deleteIfExists(part.toPath());
        }
        System.out.println("OK: pause, range resume, reject bad offset, restart on 200, discard corrupt prefix");
    }

    private static void require(boolean condition) {
        if (!condition) throw new AssertionError();
    }
}
