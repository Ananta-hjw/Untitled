package com.untitled.rpg;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * 저장 백업을 파일로 내보낸다. WebView는 웹 페이지의 내려받기를 처리하지 않으므로,
 * 안드로이드의 「저장할 곳 고르기」 창을 띄워 사용자가 고른 자리에 쓴다(따로 권한이 필요 없다).
 */
@CapacitorPlugin(name = "SaveExport")
public class SaveExportPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name");
        if (name == null || call.getString("text") == null) {
            call.reject("name과 text가 필요하다");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, intent, "written");
    }

    @ActivityCallback
    private void written(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        Uri uri = result.getResultCode() == Activity.RESULT_OK && data != null ? data.getData() : null;
        if (uri != null) {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IOException("파일을 열지 못했다");
                out.write(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
            } catch (IOException | SecurityException e) {
                call.reject("파일에 쓰지 못했다", e);
                return;
            }
        }
        JSObject answer = new JSObject();
        answer.put("saved", uri != null);
        call.resolve(answer);
    }
}
