package jp.kotonoha.shoin;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;

import java.util.ArrayList;
import java.util.List;

final class QuickLinks {
    private static final String[][] ENTRIES = {
        {"lesson", "继续上课", "#learn/continue"},
        {"book", "接着读", "#reading/continue"},
        {"cards", "单词复习", "#fsrs"},
        {"map", "日本风土志", "#atlas"}
    };

    static String destination(Context context, Intent intent) {
        if (intent != null) {
            for (String[] entry : ENTRIES) {
                if ((context.getPackageName() + "." + entry[0]).equals(intent.getAction())) return entry[2];
            }
        }
        return "";
    }

    static void install(Context context) {
        ShortcutManager manager = context.getSystemService(ShortcutManager.class);
        if (manager == null) return;
        try {
            int count = Math.min(manager.getMaxShortcutCountPerActivity(), ENTRIES.length);
            if (count == 0 || manager.getDynamicShortcuts().size() == count) return;
            List<ShortcutInfo> items = new ArrayList<>();
            for (int i = 0; i < count; i++) {
                String id = ENTRIES[i][0];
                int icon = context.getResources().getIdentifier("quick_" + id, "drawable", context.getPackageName());
                Intent intent = new Intent(context, Shoin.class)
                    .setAction(context.getPackageName() + "." + id)
                    .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                items.add(new ShortcutInfo.Builder(context, id)
                    .setShortLabel(ENTRIES[i][1])
                    .setIcon(Icon.createWithResource(context, icon))
                    .setRank(i)
                    .setIntent(intent)
                    .build());
            }
            manager.setDynamicShortcuts(items);
        } catch (IllegalStateException ignored) {
            // Android may still have credential storage locked during launch.
        }
    }
}
