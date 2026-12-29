package com.xhln.host

import android.content.Context
import android.graphics.Bitmap
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.View
import fi.iki.elonen.NanoHTTPD
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

/**
 * Localhost-only HTTP rendering server (`127.0.0.1:<port>`) powered by NanoHTTPD.
 *
 * Endpoints:
 *  - `GET  /v1/health`  → server version, Android API level, status
 *  - `POST /v1/render`  → inflate, measure, layout, extract boundsDp, render PNG/WebP base64
 *  - `POST /v1/measure` → inflate, measure, layout, extract boundsDp (skips bitmap encoding)
 *  - `POST /v1/clear`   → clears cached bitmaps
 */
class XhlnHttpServer(
    private val context: Context,
    port: Int,
    private val tokenProvider: () -> String,
    private val onStatsUpdate: (renders: Long, lastMs: Long, lastError: String?) -> Unit
) : NanoHTTPD("127.0.0.1", port) {

    private val mainHandler = Handler(Looper.getMainLooper())
    private val drawableFactory = DrawableFactory(context)
    private val inflator = NativeViewInflator(context, drawableFactory)
    @Volatile private var totalRenders: Long = 0

    override fun serve(session: IHTTPSession): Response {
        if (session.method == Method.OPTIONS) {
            return addCors(newFixedLengthResponse(Response.Status.NO_CONTENT, "text/plain", ""))
        }

        val uri = session.uri ?: "/"
        if (uri == "/v1/health" && session.method == Method.GET) {
            val obj = JSONObject().apply {
                put("ok", true)
                put("server", "xhln-companion-host")
                put("version", "1.0.0")
                put("protocol", 1)
                put("apiLevel", Build.VERSION.SDK_INT)
                put("totalRenders", totalRenders)
            }
            return addCors(jsonResponse(Response.Status.OK, obj))
        }

        // Authenticate mutating/render endpoints via X-XHLN-Token
        val expectedToken = tokenProvider().trim()
        val providedToken = session.headers["x-xhln-token"]?.trim().orEmpty()
        if (expectedToken.isNotEmpty() && providedToken != expectedToken) {
            return addCors(jsonResponse(Response.Status.UNAUTHORIZED, JSONObject().apply {
                put("error", "Invalid or missing X-XHLN-Token header")
                put("code", "UNAUTHORIZED")
            }))
        }

        return when {
            uri == "/v1/clear" && session.method == Method.POST -> {
                drawableFactory.clear()
                addCors(jsonResponse(Response.Status.OK, JSONObject().apply { put("ok", true) }))
            }
            (uri == "/v1/render" || uri == "/v1/measure") && session.method == Method.POST -> {
                handleLayoutRequest(session, includeBitmap = uri == "/v1/render")
            }
            else -> addCors(jsonResponse(Response.Status.NOT_FOUND, JSONObject().apply {
                put("error", "Unknown endpoint: $uri")
            }))
        }
    }

    private fun handleLayoutRequest(session: IHTTPSession, includeBitmap: Boolean): Response {
        val startMs = System.currentTimeMillis()
        val bodyStr = try {
            val files = HashMap<String, String>()
            session.parseBody(files)
            files["postData"].orEmpty()
        } catch (e: Exception) {
            onStatsUpdate(totalRenders, 0, e.message)
            return addCors(jsonResponse(Response.Status.BAD_REQUEST, JSONObject().apply {
                put("error", "Failed reading request body: ${e.message}")
            }))
        }

        val req = try {
            JSONObject(bodyStr)
        } catch (e: Exception) {
            onStatsUpdate(totalRenders, 0, "Invalid JSON payload")
            return addCors(jsonResponse(Response.Status.BAD_REQUEST, JSONObject().apply {
                put("error", "Invalid JSON payload: ${e.message}")
            }))
        }

        val rootJson = req.optJSONObject("root") ?: return addCors(
            jsonResponse(Response.Status.BAD_REQUEST, JSONObject().apply {
                put("error", "Missing 'root' node in payload")
            })
        )

        val revision = req.optInt("revision", 0)
        val viewport = req.optJSONObject("viewport") ?: JSONObject()
        val widthDp = viewport.optDouble("widthDp", 360.0).toFloat().coerceAtLeast(1f)
        val heightDp = viewport.optDouble("heightDp", 800.0).toFloat().coerceAtLeast(1f)
        val density = viewport.optDouble("density", context.resources.displayMetrics.density.toDouble())
            .toFloat().coerceAtLeast(0.5f)
        val fontScale = viewport.optDouble("fontScale", context.resources.configuration.fontScale.toDouble())
            .toFloat().coerceAtLeast(0.5f)
        val bitmapFormat = req.optString("bitmapFormat", "png")
        val drawablesMap = req.optJSONObject("drawables")

        val widthPx = (widthDp * density).roundToInt().coerceAtLeast(1)
        val heightPx = (heightDp * density).roundToInt().coerceAtLeast(1)

        var nodesJson = JSONArray()
        var diagnostics = emptyList<JSONObject>()
        var bitmap: Bitmap? = null
        var uiError: Throwable? = null
        val latch = CountDownLatch(1)

        // Inflate, measure, layout, extract geometry, and snapshot Bitmap strictly on Android UI thread
        mainHandler.post {
            try {
                val result = inflator.inflate(rootJson, drawablesMap, density, fontScale)
                val rootView = result.rootView
                val wSpec = View.MeasureSpec.makeMeasureSpec(widthPx, View.MeasureSpec.EXACTLY)
                val hSpec = View.MeasureSpec.makeMeasureSpec(heightPx, View.MeasureSpec.EXACTLY)
                rootView.measure(wSpec, hSpec)
                rootView.layout(0, 0, widthPx, heightPx)
                nodesJson = GeometryExtractor.extract(rootView, result.nodeMetaMap, density)
                diagnostics = result.diagnostics
                if (includeBitmap) {
                    bitmap = BitmapRenderer.drawToBitmap(rootView, widthPx, heightPx)
                }
            } catch (t: Throwable) {
                uiError = t
            } finally {
                latch.countDown()
            }
        }

        val finished = latch.await(8, TimeUnit.SECONDS)
        if (!finished) {
            onStatsUpdate(totalRenders, 0, "UI thread render timed out")
            return addCors(jsonResponse(Response.Status.INTERNAL_ERROR, JSONObject().apply {
                put("error", "Native layout pass timed out")
            }))
        }

        uiError?.let { err ->
            onStatsUpdate(totalRenders, 0, err.message)
            return addCors(jsonResponse(Response.Status.INTERNAL_ERROR, JSONObject().apply {
                put("error", err.message ?: err.javaClass.simpleName)
            }))
        }

        // Encode PNG/WebP safely off the UI thread
        var bitmapBase64: String? = null
        var bitmapMime = "image/png"
        bitmap?.let { bmp ->
            val (b64, mime) = BitmapRenderer.encode(bmp, bitmapFormat)
            bitmapBase64 = b64
            bitmapMime = mime
        }

        val elapsedMs = (System.currentTimeMillis() - startMs).coerceAtLeast(0)
        totalRenders += 1
        onStatsUpdate(totalRenders, elapsedMs, null)

        val responseObj = JSONObject().apply {
            put("revision", revision)
            put("renderTimeMs", elapsedMs)
            put("viewport", JSONObject().apply {
                put("widthDp", widthDp.toDouble())
                put("heightDp", heightDp.toDouble())
                put("density", density.toDouble())
                put("densityDpi", (density * 160f).roundToInt())
                put("fontScale", fontScale.toDouble())
            })
            put("nodes", nodesJson)
            if (bitmapBase64 != null) {
                put("bitmapBase64", bitmapBase64)
                put("bitmapMime", bitmapMime)
            }
            put("diagnostics", JSONArray().apply {
                diagnostics.forEach { put(it) }
            })
        }

        return addCors(jsonResponse(Response.Status.OK, responseObj))
    }

    private fun jsonResponse(status: Response.Status, json: JSONObject): Response {
        return newFixedLengthResponse(status, "application/json; charset=utf-8", json.toString())
    }

    private fun addCors(response: Response): Response {
        response.addHeader("Access-Control-Allow-Origin", "*")
        response.addHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        response.addHeader("Access-Control-Allow-Headers", "Content-Type, X-XHLN-Token, X-XHLN-Protocol")
        return response
    }
}
