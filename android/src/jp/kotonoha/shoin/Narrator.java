package jp.kotonoha.shoin;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Locale;
import java.util.Set;

final class Narrator {
    interface Notify { void speech(String kind, String id); }
    private final Notify listener;
    private final Context context;
    private TextToSpeech engine;
    private JSONObject pending;
    private boolean ready;
    private boolean available;

    Narrator(Context app, Notify events) {
        listener = events;
        context = app;
    }

    void speak(JSONObject request) {
        if (engine == null) {
            pending = request;
            engine = new TextToSpeech(context, this::onInit);
        } else if (!ready) pending = request;
        else play(request);
    }

    private void onInit(int result) {
        if (engine == null) return;
        ready = true;
        if (result == TextToSpeech.SUCCESS && engine.setLanguage(Locale.JAPAN) >= 0) {
            Set<Voice> voices = engine.getVoices();
            Voice voice = engine.getVoice();
            if (voices != null && (voice == null || voice.isNetworkConnectionRequired())) {
                for (Voice option : voices) {
                    if (option.getLocale().getLanguage().equals("ja") && !option.isNetworkConnectionRequired()) {
                        engine.setVoice(option);
                        break;
                    }
                }
            }
            voice = engine.getVoice();
            available = voice != null && voice.getLocale().getLanguage().equals("ja") && !voice.isNetworkConnectionRequired();
            engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String token) {
                    if (token.contains(":first:")) listener.speech("start", id(token));
                }
                @Override public void onDone(String token) {
                    if (token.endsWith(":last")) listener.speech("done", id(token));
                }
                @Override public void onError(String token) { listener.speech("error", id(token)); }
                private String id(String token) { return token.split(":")[0]; }
            });
        }
        if (pending != null) play(pending);
        pending = null;
    }

    private void play(JSONObject request) {
        String id = request.optString("id");
        JSONArray lines = request.optJSONArray("lines");
        if (!available || lines == null || lines.length() == 0) {
            listener.speech("error", id);
            return;
        }
        engine.setSpeechRate((float) request.optDouble("rate", 1));
        engine.setPitch((float) request.optDouble("pitch", 1));
        for (int i = 0; i < lines.length(); i++) {
            String token = id + ":" + (i == 0 ? "first" : i) + ":" + (i + 1 == lines.length() ? "last" : "");
            if (engine.speak(lines.optString(i), i == 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, token) < 0) {
                engine.stop();
                listener.speech("error", id);
                break;
            }
        }
    }

    void stop() {
        pending = null;
        if (engine != null && ready && available) engine.stop();
    }

    void destroy() {
        stop();
        if (engine != null) engine.shutdown();
        engine = null;
    }
}
