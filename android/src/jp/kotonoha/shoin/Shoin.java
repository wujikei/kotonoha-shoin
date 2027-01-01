package jp.kotonoha.shoin;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import static java.nio.charset.StandardCharsets.UTF_8;

public final class Shoin extends Activity {
    private static final int BOOK = 11, BACKUP = 12, PACK = 13, MIC = 14;
    private static final String ENTRY = Library.ORIGIN + "/index.html";
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private Library library;
    private WebView web;
    private WebMessagePort bridge;
    private Narrator narrator;
    private ValueCallback<Uri[]> pendingFiles;
    private PermissionRequest pendingAudio;
    private String backup;
    private boolean copying;
    private volatile boolean pauseDownload;
    private String downloading = "";
    private long received;
    private String route;

    @Override protected void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        route = savedState == null ? QuickLinks.destination(this, getIntent()) : savedState.getString("route", "");
        io.execute(() -> {
            try {
                Library loaded = new Library(getApplicationContext());
                runOnUiThread(() -> {
                    if (isDestroyed()) {
                        try { loaded.close(); } catch (IOException ignored) {}
                        return;
                    }
                    library = loaded;
                    web.loadUrl(ENTRY + (route.startsWith("#") ? route : ""));
                });
                QuickLinks.install(getApplicationContext());
            } catch (IOException | JSONException ex) {
                runOnUiThread(() -> {
                    if (!isDestroyed()) new AlertDialog.Builder(this)
                        .setMessage("未能读取内置书库。请用完整安装包覆盖安装，保留学习记录。")
                        .setPositiveButton("关闭", (dialog, which) -> finish()).show();
                });
            }
        });
        boolean debug = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(debug);
        web = new WebView(this);
        web.setForegroundGravity(Gravity.CENTER);
        web.setForeground(getApplicationInfo().loadIcon(getPackageManager()));
        setContentView(web);
        applyColor(getPreferences(MODE_PRIVATE).getString("paper", "#faf7ef"));
        WebSettings options = web.getSettings();
        options.setJavaScriptEnabled(true);
        options.setDomStorageEnabled(true);
        options.setAllowFileAccess(false);
        options.setAllowContentAccess(false);
        options.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        options.setMediaPlaybackRequiresUserGesture(false);
        options.setTextZoom(100);
        options.setBuiltInZoomControls(true);
        options.setDisplayZoomControls(false);
        narrator = new Narrator(getApplicationContext(), (kind, id) -> runOnUiThread(() -> send("speech", kind, id)));
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return library.fetch(request);
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!request.isForMainFrame()) return true;
                if (Library.internal(url)) {
                    String path = url.getPath();
                    return path == null || !("/index.html".equals(path) || "/".equals(path)
                        || path.endsWith(".jpg") || path.endsWith(".png") || path.endsWith(".txt"));
                }
                if ("https".equals(url.getScheme()) || "http".equals(url.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE)); }
                    catch (ActivityNotFoundException e) { toast("请使用手机浏览器查看出处。"); }
                }
                return true;
            }

            @Override public void onPageStarted(WebView view, String url, Bitmap icon) {
                disconnect();
                narrator.stop();
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (bridge != null || !url.split("#", 2)[0].equals(ENTRY)) return;
                if (view.getForeground() != null) {
                    view.postVisualStateCallback(0, new WebView.VisualStateCallback() {
                        @Override public void onComplete(long request) {
                            if (!isDestroyed()) view.setForeground(null);
                        }
                    });
                }
                WebMessagePort[] channel = web.createWebMessageChannel();
                bridge = channel[0];
                bridge.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                    @Override public void onMessage(WebMessagePort port, WebMessage message) {
                        if (bridge != channel[0] || isDestroyed()) return;
                        try { receive(new JSONObject(message.getData())); }
                        catch (JSONException e) { toast("无法读取这条操作。"); }
                    }
                });
                web.postWebMessage(new WebMessage("shoin", new WebMessagePort[]{channel[1]}), Library.ORIGIN);
                if (copying) send("progress", downloading.isEmpty() ? "正在装入…" : "", downloading);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> reply, FileChooserParams options) {
                if (pendingFiles != null) pendingFiles.onReceiveValue(null);
                pendingFiles = reply;
                Intent picker = selectDocument();
                String wanted = String.join(",", options.getAcceptTypes());
                picker.putExtra(Intent.EXTRA_MIME_TYPES, wanted.contains("json")
                    ? new String[]{"application/json", "text/plain", "application/octet-stream"}
                    : new String[]{"text/plain", "application/epub+zip", "application/zip", "application/octet-stream"});
                if (!choose(picker, BOOK)) { pendingFiles = null; reply.onReceiveValue(null); }
                return true;
            }

            @Override public void onPermissionRequest(PermissionRequest req) {
                if (!Library.internal(req.getOrigin()) || pendingAudio != null ||
                    !Arrays.asList(req.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) {
                    req.deny();
                    return;
                }
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    req.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                } else {
                    pendingAudio = req;
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC);
                }
            }

            @Override public void onPermissionRequestCanceled(PermissionRequest req) {
                if (pendingAudio == req) pendingAudio = null;
            }
        });
    }

    private void disconnect() {
        if (bridge != null) bridge.close();
        bridge = null;
    }

    private void receive(JSONObject action) throws JSONException {
        switch (action.getString("type")) {
            case "theme": applyColor(action.getString("color")); break;
            case "speak": narrator.speak(action); break;
            case "stop": narrator.stop(); break;
            case "backup":
                if (backup != null) return;
                backup = action.getString("json");
                Intent out = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE, action.getString("filename"));
                if (!choose(out, BACKUP)) backup = null;
                break;
            case "volumes":
                if (!copying) choose(selectDocument().putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), PACK);
                break;
            case "download":
                if (!copying) download(action.getString("key"));
                break;
            case "pauseDownload":
                if (!downloading.isEmpty()) {
                    pauseDownload = true;
                    send("progress", "正在暂停…", downloading);
                }
                break;
            case "discard":
                if (!copying) {
                    try { library.discard(action.getString("key")); send("shelf", "已清除未完成的下载。", ""); }
                    catch (IOException e) { send("shelf", "清除失败，请重试。", ""); }
                }
                break;
            case "remove":
                String key = action.getString("key");
                if (!copying) new AlertDialog.Builder(this).setTitle("移除这册离线馆藏？")
                    .setMessage("只删除应用里的副本。原始 ZIP 和学习记录都会保留。")
                    .setNegativeButton("取消", null).setPositiveButton("移除", (d, i) -> {
                        try { library.remove(key); send("shelf", "已移除应用内副本。", ""); }
                        catch (IOException e) { send("shelf", "移除失败，请重试。", ""); }
                    }).show();
                break;
        }
    }

    private void send(String type, String message, String id) {
        if (bridge == null || isDestroyed()) return;
        try {
            JSONObject event = new JSONObject().put("type", type).put("message", message).put("id", id);
            if ("shelf".equals(type)) event.put("state", library.status());
            if ("progress".equals(type)) event.put("received", received);
            bridge.postMessage(new WebMessage(event.toString()));
        } catch (JSONException impossible) { throw new AssertionError(impossible); }
    }

    private void applyColor(String hex) {
        if (!hex.matches("#[0-9a-fA-F]{6}")) return;
        int color = Color.parseColor(hex);
        web.setBackgroundColor(color);
        getWindow().setStatusBarColor(color);
        getWindow().setNavigationBarColor(color);
        getWindow().getDecorView().setSystemUiVisibility(Color.luminance(color) > .45
            ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
        getPreferences(MODE_PRIVATE).edit().putString("paper", hex).apply();
    }

    private Intent selectDocument() {
        return new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
    }

    private boolean choose(Intent intent, int code) {
        try { startActivityForResult(intent, code); return true; }
        catch (ActivityNotFoundException e) { toast("未找到系统文件选择器。"); return false; }
    }

    private void toast(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] grants) {
        super.onRequestPermissionsResult(code, names, grants);
        if (code == MIC && pendingAudio != null) {
            if (grants.length == 1 && grants[0] == PackageManager.PERMISSION_GRANTED)
                pendingAudio.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else pendingAudio.deny();
            pendingAudio = null;
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        boolean valid = result == RESULT_OK && data != null;
        Uri uri = valid ? data.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;
        if (code == BOOK && pendingFiles != null) {
            pendingFiles.onReceiveValue(uri == null ? null : new Uri[]{uri});
            pendingFiles = null;
        }
        if (code == BACKUP) {
            String json = backup;
            backup = null;
            if (json != null && uri != null) save(uri, json);
        }
        if (code == PACK && valid) {
            List<Uri> inputs = new ArrayList<>();
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri src = clip.getItemAt(i).getUri();
                    if (src != null && "content".equals(src.getScheme())) inputs.add(src);
                }
            } else if (uri != null) inputs.add(uri);
            if (!inputs.isEmpty()) install(inputs);
        }
    }

    private void save(Uri uri, String json) {
        io.execute(() -> {
            try (OutputStream stream = getContentResolver().openOutputStream(uri, "wt")) {
                if (stream == null) throw new IOException();
                stream.write(json.getBytes(UTF_8));
            } catch (IOException | SecurityException e) {
                runOnUiThread(() -> toast("保存失败，请重选目录。"));
                return;
            }
            runOnUiThread(() -> toast("已导出学习记录。"));
        });
    }

    private void beginTransfer() {
        copying = true;
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private void finishTransfer(String message) {
        runOnUiThread(() -> {
            if (isDestroyed()) return;
            copying = false;
            received = 0;
            downloading = "";
            getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            send("shelf", message, "");
        });
    }

    private void download(String key) {
        beginTransfer();
        downloading = key;
        pauseDownload = false;
        received = library.received(key);
        send("progress", "正在连接…", key);
        io.execute(() -> {
            try {
                String result = library.download(key, () -> pauseDownload || Thread.currentThread().isInterrupted(),
                    count -> runOnUiThread(() -> {
                        received = count;
                        if (!pauseDownload) send("progress", "", key);
                    }));
                finishTransfer(result);
            } catch (IOException | SecurityException e) {
                finishTransfer(pauseDownload ? "已暂停。" : "未装入。可重试下载，或从云盘选取完整 ZIP。");
            }
        });
    }

    private void install(List<Uri> inputs) {
        beginTransfer();
        io.execute(() -> {
            List<String> results = new ArrayList<>();
            for (Uri uri : inputs) {
                String prefix = (results.size() + 1) + " / " + inputs.size() + "　";
                runOnUiThread(() -> send("progress", prefix + "正在读取…", ""));
                try (InputStream source = getContentResolver().openInputStream(uri)) {
                    if (source == null) throw new IOException();
                    results.add(library.install(source, count -> runOnUiThread(() ->
                        send("progress", prefix + "已读取 " + (count / 1048576) + " MiB", ""))));
                } catch (IOException | SecurityException e) { results.add("读取失败，请检查文件与可用空间。"); }
                if (Thread.currentThread().isInterrupted()) break;
            }
            finishTransfer(String.join(" ", results));
        });
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String next = QuickLinks.destination(this, intent);
        if (next.isEmpty()) return;
        route = next;
        if (library != null) web.loadUrl(ENTRY + next);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        String url = web.getUrl();
        state.putString("route", url == null ? route : url.startsWith(ENTRY + "#") ? url.substring(ENTRY.length()) : "");
        super.onSaveInstanceState(state);
    }

    @Override public void onBackPressed() {
        if (web == null) return;
        web.evaluateJavascript("window.shoinBack ? window.shoinBack() : false", handled -> {
            if (isDestroyed() || "true".equals(handled)) return;
            if (web.canGoBack()) web.goBack();
            else if (web.getUrl() != null && web.getUrl().startsWith(ENTRY + "#") && !web.getUrl().equals(ENTRY + "#home"))
                web.evaluateJavascript("location.replace('#home')", null);
            else moveTaskToBack(true);
        });
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override protected void onDestroy() {
        disconnect();
        narrator.destroy();
        if (pendingFiles != null) pendingFiles.onReceiveValue(null);
        web.destroy();
        io.shutdownNow();
        if (library != null) try { library.close(); } catch (IOException ignored) {}
        super.onDestroy();
    }
}
