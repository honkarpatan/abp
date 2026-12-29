package com.xhln.host

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.os.Build
import android.util.Base64
import android.util.LruCache
import org.json.JSONObject
import kotlin.math.roundToInt

/**
 * Converts resolved drawable descriptors (bitmaps, shapes, colors, selectors, layer-lists)
 * sent by `xhln` into real Android Drawable objects with LRU caching.
 */
class DrawableFactory(private val context: Context) {
    private val bitmapCache = object : LruCache<String, Bitmap>(24 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap): Int = value.byteCount
    }

    fun clear() {
        bitmapCache.evictAll()
    }

    fun resolve(
        value: String?,
        drawablesMap: JSONObject?,
        density: Float
    ): Drawable? {
        if (value.isNullOrBlank()) return null
        val trimmed = value.trim()

        if (trimmed.startsWith("@resolved_drawable/") && drawablesMap != null) {
            val key = trimmed.removePrefix("@resolved_drawable/")
            val desc = drawablesMap.optJSONObject(key) ?: return null
            return fromDescriptor(key, desc, drawablesMap, density)
        }

        val parsedColor = parseColorSafe(trimmed)
        if (parsedColor != null) {
            return ColorDrawable(parsedColor)
        }

        return null
    }

    fun fromDescriptor(
        cacheKey: String,
        desc: JSONObject,
        drawablesMap: JSONObject?,
        density: Float
    ): Drawable? {
        return when (desc.optString("kind")) {
            "color" -> {
                val c = parseColorSafe(desc.optString("color")) ?: return null
                ColorDrawable(c)
            }
            "bitmap" -> createBitmapDrawable(cacheKey, desc)
            "shape" -> createShapeDrawable(desc, density)
            "selector" -> {
                val def = desc.optJSONObject("defaultDrawable") ?: return null
                fromDescriptor("${cacheKey}_sel", def, drawablesMap, density)
            }
            "ref" -> {
                val refKey = desc.optString("key")
                val target = drawablesMap?.optJSONObject(refKey) ?: return null
                fromDescriptor(refKey, target, drawablesMap, density)
            }
            "layer-list" -> createLayerDrawable(cacheKey, desc, drawablesMap, density)
            else -> null
        }
    }

    private fun createBitmapDrawable(cacheKey: String, desc: JSONObject): Drawable? {
        val cached = bitmapCache.get(cacheKey)
        if (cached != null && !cached.isRecycled) {
            return BitmapDrawable(context.resources, cached)
        }

        val base64 = desc.optString("base64", "").ifBlank {
            val dataUrl = desc.optString("dataUrl", "")
            if (dataUrl.contains(",")) dataUrl.substringAfter(",") else ""
        }
        if (base64.isBlank()) return null

        return try {
            val bytes = Base64.decode(base64, Base64.DEFAULT)
            val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
            bitmapCache.put(cacheKey, bmp)
            BitmapDrawable(context.resources, bmp)
        } catch (_: Throwable) {
            null
        }
    }

    private fun createShapeDrawable(desc: JSONObject, density: Float): Drawable {
        val gd = GradientDrawable()
        gd.shape = when (desc.optString("shape", "rectangle")) {
            "oval" -> GradientDrawable.OVAL
            "line" -> GradientDrawable.LINE
            "ring" -> GradientDrawable.RING
            else -> GradientDrawable.RECTANGLE
        }

        desc.optString("solidColor", "").takeIf { it.isNotBlank() }?.let {
            parseColorSafe(it)?.let { color -> gd.setColor(color) }
        }

        desc.optJSONObject("gradient")?.let { grad ->
            val colorsList = mutableListOf<Int>()
            parseColorSafe(grad.optString("startColor"))?.let { colorsList.add(it) }
            parseColorSafe(grad.optString("centerColor"))?.let { colorsList.add(it) }
            parseColorSafe(grad.optString("endColor"))?.let { colorsList.add(it) }
            if (colorsList.size >= 2) {
                gd.colors = colorsList.toIntArray()
                val angle = ((grad.optDouble("angle", 0.0) % 360) + 360) % 360
                gd.orientation = when (angle.roundToInt()) {
                    45 -> GradientDrawable.Orientation.BL_TR
                    90 -> GradientDrawable.Orientation.BOTTOM_TOP
                    135 -> GradientDrawable.Orientation.BR_TL
                    180 -> GradientDrawable.Orientation.RIGHT_LEFT
                    225 -> GradientDrawable.Orientation.TR_BL
                    270 -> GradientDrawable.Orientation.TOP_BOTTOM
                    315 -> GradientDrawable.Orientation.TL_BR
                    else -> GradientDrawable.Orientation.LEFT_RIGHT
                }
            }
        }

        desc.optJSONObject("stroke")?.let { stroke ->
            val widthPx = parseDimenPx(stroke.optString("width", "1dp"), density, 1f).roundToInt()
            val color = parseColorSafe(stroke.optString("color")) ?: Color.BLACK
            val dashW = stroke.optString("dashWidth", "").takeIf { it.isNotBlank() }?.let {
                parseDimenPx(it, density, 1f)
            } ?: 0f
            val dashGap = stroke.optString("dashGap", "").takeIf { it.isNotBlank() }?.let {
                parseDimenPx(it, density, 1f)
            } ?: 0f
            gd.setStroke(widthPx, color, dashW, dashGap)
        }

        desc.optJSONObject("corners")?.let { corners ->
            val r = corners.optString("radius", "").takeIf { it.isNotBlank() }?.let {
                parseDimenPx(it, density, 1f)
            }
            val tl = corners.optString("topLeftRadius", "").takeIf { it.isNotBlank() }?.let {
                parseDimenPx(it, density, 1f)
            } ?: r ?: 0f
            val tr = corners.optString("topRightRadius", "").takeIf { it.isNotBlank() }?.let {
                parseDimenPx(it, density, 1f)
            } ?: r ?: 0f
            val br = corners.optString("bottomRightRadius", "").takeIf { it.isNotBlank() }?.let {
                parseDimenPx(it, density, 1f)
            } ?: r ?: 0f
            val bl = corners.optString("bottomLeftRadius", "").takeIf { it.isNotBlank() }?.let {
                parseDimenPx(it, density, 1f)
            } ?: r ?: 0f

            if (r != null && tl == r && tr == r && br == r && bl == r) {
                gd.cornerRadius = r
            } else {
                gd.cornerRadii = floatArrayOf(tl, tl, tr, tr, br, br, bl, bl)
            }
        }

        desc.optJSONObject("size")?.let { size ->
            val w = size.optString("width", "").takeIf { it.isNotBlank() }?.let {
                parseDimenPx(it, density, 1f).roundToInt()
            } ?: -1
            val h = size.optString("height", "").takeIf { it.isNotBlank() }?.let {
                parseDimenPx(it, density, 1f).roundToInt()
            } ?: -1
            if (w > 0 || h > 0) gd.setSize(w, h)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            desc.optJSONObject("padding")?.let { pad ->
                gd.setPadding(
                    parseDimenPx(pad.optString("left", "0dp"), density, 1f).roundToInt(),
                    parseDimenPx(pad.optString("top", "0dp"), density, 1f).roundToInt(),
                    parseDimenPx(pad.optString("right", "0dp"), density, 1f).roundToInt(),
                    parseDimenPx(pad.optString("bottom", "0dp"), density, 1f).roundToInt()
                )
            }
        }

        return gd
    }

    private fun createLayerDrawable(
        cacheKey: String,
        desc: JSONObject,
        drawablesMap: JSONObject?,
        density: Float
    ): Drawable? {
        val arr = desc.optJSONArray("layers") ?: return null
        val list = mutableListOf<Drawable>()
        val insets = mutableListOf<IntArray>()

        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            val childDesc = item.optJSONObject("drawable") ?: continue
            val drawable = fromDescriptor("${cacheKey}_l$i", childDesc, drawablesMap, density) ?: continue
            list.add(drawable)
            insets.add(
                intArrayOf(
                    parseDimenPx(item.optString("insetLeft", "0dp"), density, 1f).roundToInt(),
                    parseDimenPx(item.optString("insetTop", "0dp"), density, 1f).roundToInt(),
                    parseDimenPx(item.optString("insetRight", "0dp"), density, 1f).roundToInt(),
                    parseDimenPx(item.optString("insetBottom", "0dp"), density, 1f).roundToInt()
                )
            )
        }

        if (list.isEmpty()) return null
        val layer = LayerDrawable(list.toTypedArray())
        for (i in list.indices) {
            val inset = insets[i]
            layer.setLayerInset(i, inset[0], inset[1], inset[2], inset[3])
        }
        return layer
    }

    companion object {
        fun parseColorSafe(raw: String?): Int? {
            if (raw.isNullOrBlank()) return null
            val t = raw.trim()
            if (!t.startsWith("#")) return null
            return try {
                Color.parseColor(t)
            } catch (_: IllegalArgumentException) {
                null
            }
        }

        fun parseDimenPx(raw: String?, density: Float, fontScale: Float): Float {
            if (raw.isNullOrBlank()) return 0f
            val t = raw.trim().lowercase()
            val m = Regex("^(-?\\d+(?:\\.\\d+)?)(dp|dip|sp|px|pt)?$").find(t) ?: return 0f
            val value = m.groupValues[1].toFloatOrNull() ?: return 0f
            return when (m.groupValues[2]) {
                "px" -> value
                "sp" -> value * density * fontScale
                "pt" -> value * density * (160f / 72f)
                else -> value * density
            }
        }
    }
}
