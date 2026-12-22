package com.maple.bzoffline;

import android.content.Context;
import android.graphics.Color;
import android.util.TypedValue;
import android.view.Gravity;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.TextView;

/** The original SplashScene-hr canvas uses a fixed 1280-unit design height. */
final class StartupScreen extends FrameLayout {
    private final ImageView title;
    private final TextView percentage;
    private final TextView log;

    StartupScreen(Context context) {
        super(context);
        setBackgroundResource(R.drawable.startup_paper);
        title = new ImageView(context);
        title.setImageResource(R.drawable.startup_title);
        title.setScaleType(ImageView.ScaleType.FIT_CENTER);
        addView(title);
        percentage = label(context);
        log = label(context);
    }

    private TextView label(Context context) {
        TextView view = new TextView(context);
        view.setTextColor(Color.rgb(75, 75, 75));
        view.setGravity(Gravity.CENTER);
        view.setIncludeFontPadding(false);
        addView(view);
        return view;
    }

    void showLog(String message, String progress) {
        log.setText(message);
        percentage.setText(progress);
    }

    @Override protected void onMeasure(int widthSpec, int heightSpec) {
        int width = MeasureSpec.getSize(widthSpec), height = MeasureSpec.getSize(heightSpec);
        float scale = height / 1280f;
        int textWidth = Math.min(width, Math.round(600 * scale));
        title.measure(exact(Math.min(width, Math.round(508 * scale))), exact(Math.round(91 * scale)));
        percentage.setTextSize(TypedValue.COMPLEX_UNIT_PX, 25 * scale);
        log.setTextSize(TypedValue.COMPLEX_UNIT_PX, Math.max(10 * scale, 11 * getResources().getDisplayMetrics().scaledDensity));
        percentage.measure(exact(textWidth), exact(Math.round(50 * scale)));
        log.measure(exact(textWidth), MeasureSpec.makeMeasureSpec(Math.round(130 * scale), MeasureSpec.AT_MOST));
        setMeasuredDimension(width, height);
    }

    private static int exact(int size) { return MeasureSpec.makeMeasureSpec(size, MeasureSpec.EXACTLY); }

    @Override protected void onLayout(boolean changed, int left, int top, int right, int bottom) {
        centerAt(title, 340);
        centerAt(percentage, 1090);
        centerAt(log, 1130);
    }

    private void centerAt(android.view.View view, int designY) {
        int x = (getWidth() - view.getMeasuredWidth()) / 2;
        int y = Math.round(getHeight() * designY / 1280f) - view.getMeasuredHeight() / 2;
        view.layout(x, y, x + view.getMeasuredWidth(), y + view.getMeasuredHeight());
    }
}
