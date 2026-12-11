package com.bgwfsj.mengyouzhe;

import android.content.Context;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import org.json.JSONObject;

import java.util.Locale;
import java.util.Set;

public class Bridge {
    private final Context ctx;
    private final WebView web;
    private final BackupStore backups;
    private Updater updater;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private String pendingText;
    private String pendingCbId;

    public Bridge(Context ctx, WebView web) {
        this.ctx = ctx;
        this.web = web;
        this.backups = new BackupStore(ctx);
    }

    private void respond(String cbId, JSONObject r) {
        final String script = "window.onBridgeResult && window.onBridgeResult("
                + JSONObject.quote(cbId) + "," + r.toString() + ")";
        web.post(new Runnable() {
            public void run() {
                try { web.evaluateJavascript(script, null); } catch (Exception ignored) { }
            }
        });
    }

    private JSONObject err(Exception e) {
        JSONObject r = new JSONObject();
        try {
            r.put("ok", false);
            r.put("error", e == null ? "error" : e.getMessage());
        } catch (Exception ignored) { }
        return r;
    }

    private JSONObject ok() {
        JSONObject r = new JSONObject();
        try { r.put("ok", true); } catch (Exception ignored) { }
        return r;
    }

    private JSONObject fail(String msg) {
        JSONObject r = new JSONObject();
        try { r.put("ok", false); r.put("error", msg); } catch (Exception ignored) { }
        return r;
    }

    private void respondOk(String cbId) { respond(cbId, ok()); }
    private void respondFail(String cbId, String msg) { respond(cbId, fail(msg)); }

    private void ttsEvent(final String state, final String cbId) {
        final String script = "window.mzOnTts && window.mzOnTts("
                + JSONObject.quote(state) + "," + JSONObject.quote(cbId) + ")";
        web.post(new Runnable() {
            public void run() {
                try { web.evaluateJavascript(script, null); } catch (Exception ignored) { }
            }
        });
    }

    // ---------- Native TTS (Android TextToSpeech, zh voice preferred) ----------
    private void initTts() {
        if (tts != null) return;
        tts = new TextToSpeech(ctx, new TextToSpeech.OnInitListener() {
            @Override
            public void onInit(int status) {
                if (status != TextToSpeech.SUCCESS) {
                    ttsReady = false;
                    failPending("tts-init-failed");
                    return;
                }
                if (!setupZhVoice()) {
                    ttsReady = false;
                    failPending("zh-voice-unavailable");
                    return;
                }
                ttsReady = true;
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String utteranceId) { ttsEvent("start", utteranceId); }
                    @Override public void onDone(String utteranceId) { ttsEvent("done", utteranceId); }
                    @Override public void onError(String utteranceId) { ttsEvent("error", utteranceId); }
                    @Override public void onError(String utteranceId, int errorCode) { ttsEvent("error", utteranceId); }
                    @Override public void onStop(String utteranceId, boolean interrupted) { ttsEvent("stop", utteranceId); }
                });
                if (pendingCbId != null) {
                    String text = pendingText;
                    String cbId = pendingCbId;
                    pendingText = null;
                    pendingCbId = null;
                    doSpeak(text, cbId);
                }
            }
        });
    }

    private boolean isZh(Voice v) {
        Locale l = v.getLocale();
        return l != null && "zh".equalsIgnoreCase(l.getLanguage());
    }

    // 1) prefer an installed zh voice (female first); 2) fallback to setLanguage
    private boolean setupZhVoice() {
        try {
            Set<Voice> voices = tts.getVoices();
            if (voices != null && !voices.isEmpty()) {
                Voice female = null;
                Voice any = null;
                for (Voice v : voices) {
                    if (!isZh(v)) continue;
                    if (any == null) any = v;
                    String name = v.getName() == null ? "" : v.getName().toLowerCase(Locale.ROOT);
                    if (name.contains("xiaoyan") || name.contains("huihui") || name.contains("yaoyao")
                            || name.contains("meijia") || name.contains("tingting")
                            || name.contains("female") || name.contains("nv")) {
                        female = v;
                        break;
                    }
                }
                if (female != null && tts.setVoice(female) == TextToSpeech.SUCCESS) return true;
                if (any != null && tts.setVoice(any) == TextToSpeech.SUCCESS) return true;
            }
        } catch (Exception ignored) { }
        int l1 = tts.setLanguage(Locale.CHINA);
        if (l1 != TextToSpeech.LANG_MISSING_DATA && l1 != TextToSpeech.LANG_NOT_SUPPORTED) return true;
        int l2 = tts.setLanguage(Locale.CHINESE);
        return l2 != TextToSpeech.LANG_MISSING_DATA && l2 != TextToSpeech.LANG_NOT_SUPPORTED;
    }

    private void failPending(String msg) {
        if (pendingCbId != null) {
            respondFail(pendingCbId, msg);
            pendingText = null;
            pendingCbId = null;
        }
    }

    private void doSpeak(String text, String cbId) {
        int res = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, cbId);
        if (res == TextToSpeech.ERROR) respondFail(cbId, "tts-play-error");
        else respondOk(cbId);
    }

    @JavascriptInterface
    public void speak(String text, String cbId) {
        if (text == null || text.trim().isEmpty()) { respondFail(cbId, "empty-text"); return; }
        if (tts == null) {
            pendingText = text;
            pendingCbId = cbId;
            initTts();
            return;
        }
        if (!ttsReady) { respondFail(cbId, "tts-not-ready"); return; }
        doSpeak(text, cbId);
    }

    @JavascriptInterface
    public void stopSpeak(String cbId) {
        if (pendingCbId != null) {
            pendingText = null;
            pendingCbId = null;
            respondOk(cbId);
            return;
        }
        if (tts != null && ttsReady) {
            try { tts.stop(); } catch (Exception ignored) { }
        }
        respondOk(cbId);
    }

    public void destroy() {
        if (tts != null) {
            try { tts.stop(); } catch (Exception ignored) { }
            try { tts.shutdown(); } catch (Exception ignored) { }
            tts = null;
            ttsReady = false;
        }
        pendingText = null;
        pendingCbId = null;
    }

    @JavascriptInterface
    public void backupSave(String json, String cbId) {
        try {
            backups.save(json);
            JSONObject r = new JSONObject();
            r.put("ok", true);
            r.put("backups", backups.listJson());
            respond(cbId, r);
        } catch (Exception e) { respond(cbId, err(e)); }
    }

    @JavascriptInterface
    public void backupList(String cbId) {
        try {
            JSONObject r = new JSONObject();
            r.put("ok", true);
            r.put("backups", backups.listJson());
            respond(cbId, r);
        } catch (Exception e) { respond(cbId, err(e)); }
    }

    @JavascriptInterface
    public void backupRestore(String name, String cbId) {
        try {
            String content = backups.read(name);
            JSONObject r = new JSONObject();
            r.put("ok", true);
            r.put("content", content);
            respond(cbId, r);
        } catch (Exception e) { respond(cbId, err(e)); }
    }

    @JavascriptInterface
    public void backupDelete(String name, String cbId) {
        try {
            JSONObject r = new JSONObject();
            r.put("ok", true);
            r.put("backups", backups.delete(name));
            respond(cbId, r);
        } catch (Exception e) { respond(cbId, err(e)); }
    }

    @JavascriptInterface
    public void checkUpdate(String cbId) {
        if (updater == null) updater = new Updater(ctx, web);
        updater.checkUpdate(cbId);
    }

    @JavascriptInterface
    public void startUpdate(String url, String sha256, String cbId) {
        if (updater == null) updater = new Updater(ctx, web);
        updater.startUpdate(url, sha256, cbId);
    }

    @JavascriptInterface
    public void toast(String msg) {
        Toast.makeText(ctx, msg, Toast.LENGTH_SHORT).show();
    }
}