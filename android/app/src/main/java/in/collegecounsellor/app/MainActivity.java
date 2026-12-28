package in.collegecounsellor.app;

import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {

    /** The College Finder server, whose admin panel the app shows in a frame on the Admin screen. */
    private static final String SERVER_HOST = "college-finder-eosin.vercel.app";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Edge to edge, the keyboard can draw over the page instead of shrinking it, so a typed name and the Continue
        // button went under it (tester, 21 Dec). Capacitor's own SystemBars already pads the whole window by the keyboard on
        // most phones; lifting the page again on top of that left a thin strip of page above a dark gap (Shourya, 28 Dec).
        // So lift the page only by whatever part of the keyboard the window isn't already padded for, and don't hand the
        // keyboard to the web page as well (newer WebViews shrink their view for it a second time).
        View web = bridge.getWebView();
        View decor = getWindow().getDecorView();
        if (web.getParent() instanceof View) {
            ViewCompat.setOnApplyWindowInsetsListener((View) web.getParent(), (parent, insets) -> {
                int ime = insets.isVisible(WindowInsetsCompat.Type.ime()) ? insets.getInsets(WindowInsetsCompat.Type.ime()).bottom : 0;
                int lift = Math.max(0, ime - decor.getPaddingBottom());
                ViewGroup.LayoutParams lp = web.getLayoutParams();
                if (lp instanceof ViewGroup.MarginLayoutParams && ((ViewGroup.MarginLayoutParams) lp).bottomMargin != lift) {
                    ((ViewGroup.MarginLayoutParams) lp).bottomMargin = lift;
                    web.setLayoutParams(lp);
                }
                return new WindowInsetsCompat.Builder(insets).setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE).build();
            });
        }
        // Capacitor sends every outside address to the phone's browser, frames included. Let the admin panel's frame
        // load inside the app; the app's own page and every other link still behave as before.
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame() && SERVER_HOST.equals(request.getUrl().getHost())) return false;
                return super.shouldOverrideUrlLoading(view, request);
            }
        });
    }
}
