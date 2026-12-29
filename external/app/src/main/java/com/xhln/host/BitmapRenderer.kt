package com.xhln.host

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.os.Build
import android.util.Base64
import android.view.View
import java.io.ByteArrayOutputStream

/**
 * Renders a laid-out native View into a Bitmap on the UI thread,
 * then compresses to PNG/WebP + Base64 safely off the UI thread.
 */
object BitmapRenderer {
    fun drawToBitmap(root: View, widthPx: Int, heightPx: Int): Bitmap {
        val safeW = widthPx.coerceAtLeast(1)
        val safeH = heightPx.coerceAtLeast(1)
        val bitmap = Bitmap.createBitmap(safeW, safeH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawColor(Color.TRANSPARENT)
        root.draw(canvas)
        return bitmap
    }

    fun encode(bitmap: Bitmap, format: String = "png"): Pair<String, String> {
        val out = ByteArrayOutputStream()
        val isWebp = format.equals("webp", ignoreCase = true)
        val mime = if (isWebp) "image/webp" else "image/png"
        val compressFormat = when {
            isWebp && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R -> Bitmap.CompressFormat.WEBP_LOSSY
            isWebp -> @Suppress("DEPRECATION") Bitmap.CompressFormat.WEBP
            else -> Bitmap.CompressFormat.PNG
        }
        bitmap.compress(compressFormat, if (isWebp) 90 else 100, out)
        val base64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        bitmap.recycle()
        return base64 to mime
    }
}
