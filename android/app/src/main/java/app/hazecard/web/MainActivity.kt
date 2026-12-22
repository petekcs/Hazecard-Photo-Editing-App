package app.hazecard.web

import android.Manifest
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.WindowInsets
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import java.io.IOException

/** Shows the Hazecard web app, bundled inside the APK, and adds what a WebView lacks. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var pickedFiles: ValueCallback<Array<Uri>>? = null
    private var waitingPicker: Intent? = null
    private var askedForPhotoPlaces = false
    private var locationAnswer: Pair<String, GeolocationPermissions.Callback>? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this).apply { setBackgroundColor(Color.parseColor("#0F1417")) }
        val frame = FrameLayout(this)
        frame.addView(web)
        // Keep clear of the status bar, navigation bar and keyboard.
        frame.setOnApplyWindowInsetsListener { view, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime() or WindowInsets.Type.displayCutout())
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
                WindowInsets.CONSUMED
            } else insets
        }
        setContentView(frame)

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setGeolocationEnabled(true)
        }
        web.addJavascriptInterface(Host(), "AndroidHost")
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                if (request.url.host == HOST) bundled(request.url.path.orEmpty().removePrefix("/")) else null

            // Nothing but the app itself is ever opened inside the app.
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.url.host != HOST
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                pickedFiles?.onReceiveValue(null)
                pickedFiles = callback
                val images = params.acceptTypes.any { it.startsWith("image/") }
                val pick = Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(if (images) "image/*" else "*/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                if (images) pickPhotos(pick) else startActivityForResult(pick, PICK)
                return true
            }

            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
                if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false)
                } else {
                    locationAnswer = origin to callback
                    requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), LOCATE)
                }
            }
        }
        web.loadUrl("https://$HOST/index.html")
    }

    /** Asks once for photo access, so a photo keeps its GPS position. Picking works either way. */
    private fun pickPhotos(pick: Intent) {
        val read = if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_IMAGES else Manifest.permission.READ_EXTERNAL_STORAGE
        if (askedForPhotoPlaces || checkSelfPermission(Manifest.permission.ACCESS_MEDIA_LOCATION) == PackageManager.PERMISSION_GRANTED) {
            startActivityForResult(pick, PICK)
        } else {
            askedForPhotoPlaces = true
            waitingPicker = pick
            requestPermissions(arrayOf(read, Manifest.permission.ACCESS_MEDIA_LOCATION), PHOTOS)
        }
    }

    private fun bundled(path: String): WebResourceResponse {
        val type = when (path.substringAfterLast('.')) {
            "html" -> "text/html"
            "css" -> "text/css"
            "js" -> "text/javascript"
            else -> "text/plain"
        }
        return try {
            WebResourceResponse(type, "utf-8", assets.open(path))
        } catch (e: IOException) {
            WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), null)
        }
    }

    /** Called from the page. */
    private inner class Host {
        @JavascriptInterface
        fun savePicture(name: String, base64: String): Boolean {
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, name.replace(Regex("[^A-Za-z0-9._-]"), "_"))
                put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg")
                put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Hazecard")
            }
            val uri = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return false
            return try {
                contentResolver.openOutputStream(uri)!!.use { it.write(Base64.decode(base64, Base64.DEFAULT)) }
                true
            } catch (e: Exception) {
                contentResolver.delete(uri, null, null)
                false
            }
        }
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != PICK) return
        val clip = data?.clipData
        val uris = when {
            resultCode != RESULT_OK -> null
            clip != null -> Array(clip.itemCount) { clip.getItemAt(it).uri }
            else -> data?.data?.let { arrayOf(it) }
        }
        pickedFiles?.onReceiveValue(uris)
        pickedFiles = null
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        if (requestCode == PHOTOS) {
            waitingPicker?.let { startActivityForResult(it, PICK) }
            waitingPicker = null
            return
        }
        val (origin, callback) = locationAnswer ?: return
        callback.invoke(origin, grantResults.any { it == PackageManager.PERMISSION_GRANTED }, false)
        locationAnswer = null
    }

    /** Back closes whatever is open on top before it leaves the app. */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript(
            "(() => { for (const id of ['sheet', 'confirm', 'gallery']) { const e = document.getElementById(id); if (e && !e.hidden) { e.hidden = true; return true; } } return false; })()",
        ) { closed -> if (closed != "true") moveTaskToBack(true) }
    }

    override fun onPause() {
        web.evaluateJavascript("if (typeof project !== 'undefined' && project) { store(); saveProject(); }", null)
        super.onPause()
    }

    private companion object {
        const val HOST = "appassets.androidplatform.net"
        const val PICK = 1
        const val LOCATE = 2
        const val PHOTOS = 3
    }
}
