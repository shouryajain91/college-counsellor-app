package in.collegecounsellor.app;

import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {

    /** The College Finder server, whose admin panel the app shows in a frame on the Admin screen. */
    private static final String SERVER_HOST = "college-finder-eosin.vercel.app";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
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
